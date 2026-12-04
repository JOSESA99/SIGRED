from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers


User = get_user_model()
ROLE_PERMISSION_APP_LABELS = ("accounts", "auth", "backups", "inventory")


class ManagedUserReadSerializer(serializers.ModelSerializer):
    groups = serializers.SerializerMethodField()
    direct_permission_ids = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "is_active",
            "is_staff",
            "is_superuser",
            "last_login",
            "groups",
            "direct_permission_ids",
        )

    def get_groups(self, user):
        return [
            {"id": group.pk, "name": group.name}
            for group in user.groups.all()
        ]

    def get_direct_permission_ids(self, user):
        return list(
            user.user_permissions.filter(
                content_type__app_label__in=ROLE_PERMISSION_APP_LABELS
            ).values_list("pk", flat=True)
        )


class ManagedUserWriteSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True,
        required=False,
        trim_whitespace=False,
    )
    group_ids = serializers.PrimaryKeyRelatedField(
        source="groups",
        queryset=Group.objects.all(),
        many=True,
        required=False,
    )
    permission_ids = serializers.PrimaryKeyRelatedField(
        source="user_permissions",
        queryset=Permission.objects.filter(
            content_type__app_label__in=ROLE_PERMISSION_APP_LABELS
        ),
        many=True,
        required=False,
    )

    class Meta:
        model = User
        fields = (
            "username",
            "first_name",
            "last_name",
            "email",
            "password",
            "is_active",
            "is_staff",
            "group_ids",
            "permission_ids",
        )

    def validate(self, attrs):
        if "is_superuser" in self.initial_data:
            raise serializers.ValidationError(
                "El estado de superusuario no se administra desde esta pantalla."
            )
        password = attrs.get("password")
        if not self.instance and not password:
            raise serializers.ValidationError(
                {"password": "La contraseña es obligatoria para crear un usuario."}
            )
        if password:
            try:
                validate_password(password, user=self.instance)
            except DjangoValidationError as error:
                raise serializers.ValidationError(
                    {"password": error.messages}
                ) from error
        return attrs

    def create(self, validated_data):
        groups = validated_data.pop("groups", [])
        permissions = validated_data.pop("user_permissions", [])
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        user.groups.set(groups)
        user.user_permissions.set(permissions)
        return user

    def update(self, instance, validated_data):
        groups = validated_data.pop("groups", None)
        permissions = validated_data.pop("user_permissions", None)
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        if groups is not None:
            instance.groups.set(groups)
        if permissions is not None:
            instance.user_permissions.set(permissions)
        return instance


class RoleWriteSerializer(serializers.ModelSerializer):
    permission_ids = serializers.PrimaryKeyRelatedField(
        source="permissions",
        queryset=Permission.objects.filter(
            content_type__app_label__in=ROLE_PERMISSION_APP_LABELS
        ),
        many=True,
        required=False,
    )

    class Meta:
        model = Group
        fields = ("name", "permission_ids")
