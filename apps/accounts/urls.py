from django.urls import path
from django.http import JsonResponse

from .auth_cookies import CookieTokenRefreshView
from .views import (
    RegisterAPIView,
    LoginAPIView,
    LogoutAPIView,
    MeAPIView,
    UpdateProfileAPIView,
    ContactListCreateAPIView,
    ContactDetailAPIView,
    PrivacySettingsAPIView,
    DeleteAccountAPIView,
)

app_name = "accounts"


def retired_feature(request, **kwargs):
    return JsonResponse({"detail": "请通过昵称查找并关注用户。"}, status=410)


urlpatterns = [
    path("register/", RegisterAPIView.as_view(), name="register"),
    path("login/", LoginAPIView.as_view(), name="login"),
    path("logout/", LogoutAPIView.as_view(), name="logout"),
    path("token/refresh/", CookieTokenRefreshView.as_view(), name="token-refresh"),
    path("me/", MeAPIView.as_view(), name="me"),
    path("profile/update/", UpdateProfileAPIView.as_view(), name="update-profile"),
    path("contacts/", ContactListCreateAPIView.as_view(), name="contact-list-create"),
    path("contacts/<int:pk>/", ContactDetailAPIView.as_view(), name="contact-detail"),
    path("users/lookup/", retired_feature, name="user-lookup"),
    path("privacy/", PrivacySettingsAPIView.as_view(), name="privacy-settings"),
    path("delete/", DeleteAccountAPIView.as_view(), name="delete-account"),
    path("users/<int:pk>/common-groups/", retired_feature, name="user-common-groups"),
]
