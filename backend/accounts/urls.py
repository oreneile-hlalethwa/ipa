from django.urls import path
from .views import (
    RegisterView,
    LoginView,
    MeView,
    PasswordResetRequestView,
    PasswordResetConfirmView,
)

urlpatterns = [
    path("auth/register", RegisterView.as_view(), name="register"),
    path("auth/login", LoginView.as_view(), name="login"),
    path("auth/password-reset", PasswordResetRequestView.as_view(), name="password-reset"),
    path("auth/password-reset/confirm", PasswordResetConfirmView.as_view(), name="password-reset-confirm"),
    path("me", MeView.as_view(), name="me"),
]