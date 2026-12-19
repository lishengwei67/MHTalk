import re

from rest_framework import serializers
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError

from .models import User, Profile


def _normalize_mainland_mobile(value):
    digits = re.sub(r"\D", "", str(value or ""))
    if digits.startswith("0086") and len(digits) == 15:
        digits = digits[4:]
    elif digits.startswith("86") and len(digits) == 13:
        digits = digits[2:]
    if not re.fullmatch(r"1[3-9]\d{9}", digits):
        raise serializers.ValidationError("请输入有效的中国大陆 11 位手机号。")
    return f"+86{digits}"


class ProfileSerializer(serializers.ModelSerializer):
    """
    Serializer for the Profile model.
    """

    MAX_PICTURE_BYTES = 5 * 1024 * 1024

    def validate_display_name(self, value):
        value = (value or "").strip()
        if len(value) > 100:
            raise serializers.ValidationError("Name must be 100 characters or fewer.")
        return value

    def validate_about(self, value):
        value = (value or "").strip()
        if len(value) > 139:
            raise serializers.ValidationError("About must be 139 characters or fewer.")
        return value

    def validate_birth_date(self, value):
        from django.utils import timezone

        if value and value > timezone.localdate():
            raise serializers.ValidationError("出生日期不能晚于今天。")
        return value

    def validate_profile_picture(self, value):
        if value is None:
            return value
        from apps.chat.media import IMAGE, validate_upload

        try:
            validate_upload(value, IMAGE)
        except serializers.ValidationError as exc:
            raise serializers.ValidationError("Upload an image file.") from exc
        if getattr(value, "size", 0) > self.MAX_PICTURE_BYTES:
            raise serializers.ValidationError("Profile photos must be 5 MB or smaller.")
        return value

    class Meta:
        model = Profile

        fields = (
            "display_name",
            "profile_picture",
            "about",
            "gender",
            "birth_date",
            "show_birth_date",
            "city",
            "is_online",
            "last_seen",
        )

        read_only_fields = (
            "is_online",
            "last_seen",
        )


class UserSerializer(serializers.ModelSerializer):
    """
    Serializer for the User model.
    """

    profile = ProfileSerializer(read_only=True)

    def to_representation(self, instance):
        # Privacy settings (last seen, online, photo, about) are applied for
        # the viewer of this request; see apps/accounts/privacy.py.
        from .privacy import apply_user_privacy, viewer_from_context

        data = super().to_representation(instance)
        return apply_user_privacy(data, instance, viewer_from_context(self.context))

    class Meta:
        model = User

        fields = (
            "id",
            "phone_number",
            "email",
            "is_verified",
            "date_joined",
            "profile",
        )

        read_only_fields = (
            "id",
            "is_verified",
            "date_joined",
        )


class UserRegistrationSerializer(serializers.ModelSerializer):
    """
    Serializer for user registration.
    """

    password = serializers.CharField(
        write_only=True,
        min_length=8,
        style={"input_type": "password"},
    )

    display_name = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
        max_length=100,
    )

    class Meta:
        model = User

        fields = (
            "phone_number",
            "password",
            "display_name",
        )

    def validate_phone_number(self, value):
        value = _normalize_mainland_mobile(value)

        if User.objects.filter(phone_number=value).exists():
            raise serializers.ValidationError(
                "这个手机号已经注册过了。"
            )

        return value

    def validate_password(self, value):
        """
        Validate password using Django's built-in validators.
        """

        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(e.messages) from e

        return value

    def create(self, validated_data):
        """
        Create and return a new user.
        """

        display_name = (validated_data.pop("display_name", "") or "").strip()
        user = User.objects.create_user(
            phone_number=validated_data["phone_number"],
            password=validated_data["password"],
        )
        if display_name:
            Profile.objects.filter(user=user).update(display_name=display_name)
            user.refresh_from_db()
        return user


class LoginSerializer(serializers.Serializer):
    """
    Serializer for user login.
    """

    phone_number = serializers.CharField()

    password = serializers.CharField(
        write_only=True,
        style={"input_type": "password"},
    )

    def validate_phone_number(self, value):
        return _normalize_mainland_mobile(value)

    def validate(self, attrs):
        """
        Validate user credentials.
        """

        password = attrs.get("password")

        phone_number = attrs["phone_number"]

        user = authenticate(
            phone_number=phone_number,
            password=password,
        )

        if not user:
            raise serializers.ValidationError(
                "手机号或密码错误。"
            )

        if not user.is_active:
            raise serializers.ValidationError(
                "此账号已停用。"
            )

        attrs["user"] = user

        return attrs

class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class PrivacySettingsSerializer(serializers.Serializer):
    """Settings > Privacy (all fields optional on PATCH)."""

    last_seen = serializers.ChoiceField(choices=Profile.PRIVACY_CHOICES, source="last_seen_privacy", required=False)
    online = serializers.ChoiceField(choices=Profile.ONLINE_CHOICES, source="online_privacy", required=False)
    profile_photo = serializers.ChoiceField(choices=Profile.PRIVACY_CHOICES, source="photo_privacy", required=False)
    about = serializers.ChoiceField(choices=Profile.PRIVACY_CHOICES, source="about_privacy", required=False)
    read_receipts = serializers.BooleanField(required=False)

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if validated_data:
            instance.save(update_fields=[*validated_data.keys(), "updated_at"])
        return instance


class DeleteAccountSerializer(serializers.Serializer):
    """WhatsApp asks for the phone number; we also require the password."""

    phone_number = serializers.CharField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate(self, attrs):
        from .utils import normalize_phone_variants

        user = self.context["request"].user
        if user.phone_number not in normalize_phone_variants(attrs.get("phone_number")):
            raise serializers.ValidationError({"phone_number": "The phone number doesn't match your account."})
        if not user.check_password(attrs.get("password") or ""):
            raise serializers.ValidationError({"password": "Incorrect password."})
        return attrs
