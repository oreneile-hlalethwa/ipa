import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import (
    RegisterSerializer,
    LoginSerializer,
    LearnerProfileSerializer,
    PasswordResetRequestSerializer,
    PasswordResetConfirmSerializer,
)

log = logging.getLogger(__name__)
User = get_user_model()


class RegisterView(APIView):
    """POST /api/auth/register - create a learner account, return a token."""

    permission_classes = [AllowAny]  # anyone can register

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "email": user.email,
                "name": user.full_name,
            },
            status=status.HTTP_201_CREATED,
        )

    

class LoginView(APIView):
    """POST /api/auth/login - email + password, returns a token."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]

        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "email": user.email,
                "name": user.full_name,
                "is_admin": user.is_staff,
            },
            status=status.HTTP_200_OK,
        )


class MeView(APIView):
    """GET/PATCH /api/me - the logged-in learner's own profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = getattr(request.user, "learner_profile", None)
        if profile is None:
            return Response(
                {"detail": "No learner profile for this account."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(LearnerProfileSerializer(profile).data)

    def patch(self, request):
        profile = getattr(request.user, "learner_profile", None)
        if profile is None:
            return Response(
                {"detail": "No learner profile for this account."},
                status=status.HTTP_404_NOT_FOUND,
            )
        serializer = LearnerProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


# ===================== FORGOT PASSWORD =====================

RESET_SENT_MESSAGE = (
    "If an account exists for that email, a password reset link has been sent. "
    "Please check your inbox and spam folder."
)


def send_password_reset_email(user):
    """Email the user a one-time link to choose a new password."""
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    reset_url = f"{settings.FRONTEND_URL}/user/resetpassword.html?uid={uid}&token={token}"
    if user.is_staff:
        # only decides which login page the reset page links back to;
        # the password change itself is still protected by the token
        reset_url += "&for=admin"

    profile = getattr(user, "learner_profile", None)
    name = (profile.name if profile else "") or user.full_name or "there"
    minutes = int(getattr(settings, "PASSWORD_RESET_TIMEOUT", 3600)) // 60
    valid_for = f"{minutes // 60} hour" + ("" if minutes // 60 == 1 else "s") if minutes >= 60 else f"{minutes} minutes"

    context = {
        "name": name,
        "reset_url": reset_url,
        "valid_for": valid_for,
        "logo_url": f"{settings.FRONTEND_URL}/user/images/logo.png",
    }
    subject = "Reset your Ignite Potential Academy password"
    text_body = (
        f"Hi {name},\n\n"
        f"We received a request to reset the password for your Ignite Potential Academy account.\n\n"
        f"Choose a new password here:\n{reset_url}\n\n"
        f"This link works once and expires in {valid_for}. "
        f"If you did not ask for this, you can ignore this email and your password stays the same.\n\n"
        f"Kind regards,\nIgnite Potential Academy"
    )
    html_body = render_to_string("accounts/emails/password_reset.html", context)
    send_mail(subject, text_body, settings.DEFAULT_FROM_EMAIL, [user.email], html_message=html_body)


class PasswordResetRequestView(APIView):
    """
    POST /api/auth/password-reset  {"email": "..."}
    Sends a reset link if the account exists. Always gives the same answer,
    so nobody can use this to find out which emails are registered.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip()

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is not None:
            try:
                send_password_reset_email(user)
            except Exception:  # never reveal a failure to the visitor; log it for us
                log.exception("Password reset email failed for %s", user.email)

        return Response({"detail": RESET_SENT_MESSAGE}, status=status.HTTP_200_OK)


class PasswordResetConfirmView(APIView):
    """
    POST /api/auth/password-reset/confirm  {"uid": "...", "token": "...", "password": "..."}
    Sets the new password if the link is valid. The link stops working once used.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        if not serializer.is_valid():
            if "password" in serializer.errors:
                return Response(
                    {"detail": "Your new password must be at least 6 characters."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return Response({"detail": "This reset link is invalid."}, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        invalid = Response(
            {"detail": "This reset link is invalid or has expired. Please request a new one."},
            status=status.HTTP_400_BAD_REQUEST,
        )
        try:
            user_id = force_str(urlsafe_base64_decode(data["uid"]))
            user = User.objects.get(pk=user_id, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return invalid

        if not default_token_generator.check_token(user, data["token"]):
            return invalid

        user.set_password(data["password"])
        user.save()
        # sign the account out everywhere it was logged in with the old password
        Token.objects.filter(user=user).delete()

        return Response(
            {"detail": "Your password has been changed. You can now log in.", "is_admin": user.is_staff},
            status=status.HTTP_200_OK,
        )