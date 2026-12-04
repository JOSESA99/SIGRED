from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import (
    Device,
    DeviceModel,
    CredentialProfile,
    InstitutionalUnit,
    Location,
    Vendor,
)


class FullCleanModelSerializer(serializers.ModelSerializer):
    def create(self, validated_data):
        instance = self.Meta.model(**validated_data)
        self._validate_model(instance)
        instance.save()
        return instance

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        self._validate_model(instance)
        instance.save()
        return instance

    @staticmethod
    def _validate_model(instance):
        try:
            instance.full_clean()
        except DjangoValidationError as error:
            raise serializers.ValidationError(
                getattr(error, "message_dict", {"detail": error.messages})
            ) from error


class InstitutionalUnitSerializer(FullCleanModelSerializer):
    code = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        max_length=50,
    )
    parent = serializers.PrimaryKeyRelatedField(
        queryset=InstitutionalUnit.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )

    class Meta:
        model = InstitutionalUnit
        fields = ("id", "name", "code", "unit_type", "parent", "is_active")
        read_only_fields = ("id",)

    def validate_code(self, value):
        return value or None


class LocationSerializer(FullCleanModelSerializer):
    unit = serializers.PrimaryKeyRelatedField(
        queryset=InstitutionalUnit.objects.filter(is_active=True)
    )
    parent = serializers.PrimaryKeyRelatedField(
        queryset=Location.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )

    class Meta:
        model = Location
        fields = (
            "id",
            "unit",
            "name",
            "location_type",
            "parent",
            "description",
            "is_active",
        )
        read_only_fields = ("id",)


class VendorSerializer(FullCleanModelSerializer):
    class Meta:
        model = Vendor
        fields = ("id", "name", "website", "is_active")
        read_only_fields = ("id",)


class DeviceModelSerializer(FullCleanModelSerializer):
    vendor = serializers.PrimaryKeyRelatedField(
        queryset=Vendor.objects.filter(is_active=True)
    )

    class Meta:
        model = DeviceModel
        fields = (
            "id",
            "vendor",
            "name",
            "device_family",
            "device_type",
            "notes",
            "is_active",
        )
        read_only_fields = ("id",)


class DeviceCreateSerializer(FullCleanModelSerializer):
    unit = serializers.PrimaryKeyRelatedField(
        queryset=InstitutionalUnit.objects.filter(is_active=True)
    )
    location = serializers.PrimaryKeyRelatedField(
        queryset=Location.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )
    vendor = serializers.PrimaryKeyRelatedField(
        queryset=Vendor.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )
    model = serializers.PrimaryKeyRelatedField(
        queryset=DeviceModel.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )

    class Meta:
        model = Device
        fields = (
            "name",
            "hostname",
            "management_ip",
            "serial_number",
            "asset_code",
            "unit",
            "location",
            "vendor",
            "model",
            "device_type",
            "status",
            "criticality",
            "description",
            "is_demo",
        )


class CredentialProfileSerializer(FullCleanModelSerializer):
    class Meta:
        model = CredentialProfile
        fields = (
            "id",
            "name",
            "purpose",
            "auth_type",
            "storage_reference",
            "is_active",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
