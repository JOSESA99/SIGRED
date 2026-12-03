from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Device, DeviceModel, InstitutionalUnit, Location, Vendor


class DeviceCreateSerializer(serializers.ModelSerializer):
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

    def create(self, validated_data):
        device = Device(**validated_data)
        try:
            device.full_clean()
        except DjangoValidationError as error:
            raise serializers.ValidationError(
                getattr(error, "message_dict", {"detail": error.messages})
            ) from error
        device.save()
        return device
