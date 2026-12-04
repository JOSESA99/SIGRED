from rest_framework import serializers

from .models import BackupSettings


class BackupSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = BackupSettings
        fields = (
            "key",
            "retention_max_versions",
            "retention_days",
            "max_retries",
            "failure_notification_email",
            "updated_at",
        )
        read_only_fields = ("key", "updated_at")

    def validate_retention_max_versions(self, value):
        if value < 1:
            raise serializers.ValidationError("Debe conservarse al menos una versión.")
        return value

    def validate_retention_days(self, value):
        if value < 1:
            raise serializers.ValidationError("Los días de retención deben ser mayores que cero.")
        return value
