from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from inventory.models import Device

from .models import BackupPolicy, BackupPolicyDevice, BackupSchedule, BackupSettings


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


class BackupScheduleInputSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    frequency = serializers.ChoiceField(choices=BackupSchedule.Frequency.choices)
    cron_expression = serializers.CharField(max_length=100, required=False, allow_blank=True)
    timezone = serializers.CharField(max_length=50, required=False, default="America/Lima")
    next_run_at = serializers.DateTimeField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False, default=True)

    def validate(self, attrs):
        schedule = BackupSchedule(
            frequency=attrs["frequency"],
            cron_expression=attrs.get("cron_expression", ""),
            timezone=attrs.get("timezone", "America/Lima"),
            next_run_at=attrs.get("next_run_at"),
            is_active=attrs.get("is_active", True),
        )
        try:
            schedule.clean()
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.message_dict) from error
        return attrs


class BackupPolicySerializer(serializers.ModelSerializer):
    device_ids = serializers.PrimaryKeyRelatedField(
        queryset=Device.objects.all(),
        many=True,
        required=False,
        write_only=True,
    )
    schedules = BackupScheduleInputSerializer(many=True, required=False, write_only=True)

    class Meta:
        model = BackupPolicy
        fields = (
            "id",
            "name",
            "description",
            "is_active",
            "default_retry_count",
            "default_timeout_seconds",
            "device_ids",
            "schedules",
        )
        read_only_fields = ("id",)

    @transaction.atomic
    def create(self, validated_data):
        device_list = validated_data.pop("device_ids", [])
        schedules = validated_data.pop("schedules", [])
        policy = BackupPolicy.objects.create(
            **validated_data,
            created_by=self.context["request"].user,
        )
        self._sync_devices(policy, device_list)
        self._sync_schedules(policy, schedules)
        return policy

    @transaction.atomic
    def update(self, instance, validated_data):
        device_list = validated_data.pop("device_ids", None)
        schedules = validated_data.pop("schedules", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.full_clean()
        instance.save()
        if device_list is not None:
            self._sync_devices(instance, device_list)
        if schedules is not None:
            self._sync_schedules(instance, schedules)
        return instance

    @staticmethod
    def _sync_devices(policy, devices):
        existing = {
            assignment.device_id: assignment
            for assignment in policy.device_assignments.select_related("device")
        }
        selected_ids = {device.pk for device in devices}
        for device in devices:
            assignment = existing.get(device.pk)
            if assignment:
                assignment.enabled = True
            else:
                assignment = BackupPolicyDevice(
                    policy=policy,
                    device=device,
                    enabled=True,
                )
            try:
                assignment.full_clean()
            except DjangoValidationError as error:
                raise serializers.ValidationError(error.message_dict) from error
            assignment.save()
        for device_id, assignment in existing.items():
            if device_id not in selected_ids and assignment.enabled:
                assignment.enabled = False
                assignment.save(update_fields=("enabled", "updated_at"))

    @staticmethod
    def _sync_schedules(policy, schedules):
        existing = {schedule.pk: schedule for schedule in policy.schedules.all()}
        kept_ids = set()
        for data in schedules:
            values = dict(data)
            schedule_id = values.pop("id", None)
            schedule = existing.get(schedule_id) if schedule_id else None
            if schedule_id and schedule is None:
                raise serializers.ValidationError(
                    {"schedules": f"La programación {schedule_id} no pertenece a esta política."}
                )
            if schedule is None:
                schedule = BackupSchedule(policy=policy)
            for field, value in values.items():
                setattr(schedule, field, value)
            try:
                schedule.full_clean()
            except DjangoValidationError as error:
                raise serializers.ValidationError(error.message_dict) from error
            schedule.save()
            kept_ids.add(schedule.pk)
        for schedule_id, schedule in existing.items():
            if schedule_id not in kept_ids:
                schedule.delete()
