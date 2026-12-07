from types import SimpleNamespace
from unittest.mock import Mock, patch
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate

from inventory.models import Device, InstitutionalUnit

from .api_views import create_policy_run, policy_list
from .models import (
    BackupAttempt,
    BackupPolicy,
    BackupPolicyDevice,
    BackupRun,
    BackupSchedule,
    ConfigComparison,
    ConfigVersion,
    RestorePlan,
)
from .services import (
    BackupWorkflowError,
    _validate_device_for_oxidized,
    calculate_run_status,
)
from .serializers import BackupScheduleInputSerializer


class BackupValidationTests(SimpleTestCase):
    def setUp(self):
        unit = InstitutionalUnit(id=1, name="OTI")
        self.device = Device(id=1, name="Switch", unit=unit)
        self.other_device = Device(id=2, name="Router", unit=unit)

    def test_cron_schedule_requires_expression(self):
        schedule = BackupSchedule(frequency=BackupSchedule.Frequency.CRON)

        with self.assertRaisesMessage(
            ValidationError,
            "La frecuencia cron requiere una expresión.",
        ):
            schedule.clean()

    def test_failed_attempt_requires_error_message(self):
        attempt = BackupAttempt(
            status=BackupAttempt.Status.FAILED,
            attempt_number=1,
        )

        with self.assertRaisesMessage(
            ValidationError,
            "Un intento fallido debe registrar el motivo del error.",
        ):
            attempt.clean()

    def test_finished_run_requires_valid_start_date(self):
        now = timezone.now()
        run = BackupRun(
            trigger_type=BackupRun.TriggerType.SCHEDULED,
            started_at=now,
            finished_at=now - timedelta(minutes=1),
        )

        with self.assertRaisesMessage(
            ValidationError,
            "La fecha de finalización no puede ser anterior al inicio.",
        ):
            run.clean()

    def test_comparison_versions_must_belong_to_device(self):
        first = ConfigVersion(id=1, device=self.device)
        second = ConfigVersion(id=2, device=self.other_device)
        comparison = ConfigComparison(
            device=self.device,
            from_version=first,
            to_version=second,
        )

        with self.assertRaisesMessage(
            ValidationError,
            "Las dos versiones deben pertenecer al dispositivo seleccionado.",
        ):
            comparison.clean()

    def test_restore_version_must_belong_to_device(self):
        version = ConfigVersion(id=1, device=self.other_device)
        plan = RestorePlan(device=self.device, config_version=version)

        with self.assertRaisesMessage(
            ValidationError,
            "La versión debe pertenecer al dispositivo que se recuperará.",
        ):
            plan.clean()

    def test_demo_device_can_be_assigned_for_simulation_without_real_backup_capability(self):
        device = Device(id=3, name="Demo switch", is_demo=True)
        policy = BackupPolicy(id=1, name="Demo policy", created_by_id=1)
        assignment = BackupPolicyDevice(policy=policy, device=device, enabled=True)

        assignment.clean()


class BackupRunStatusTests(SimpleTestCase):
    def test_all_success_is_success(self):
        status = calculate_run_status(
            [BackupAttempt.Status.SUCCESS, BackupAttempt.Status.SUCCESS]
        )

        self.assertEqual(status, BackupRun.Status.SUCCESS)

    def test_running_attempt_keeps_run_running(self):
        status = calculate_run_status(
            [BackupAttempt.Status.SUCCESS, BackupAttempt.Status.RUNNING]
        )

        self.assertEqual(status, BackupRun.Status.RUNNING)

    def test_terminal_mixed_results_are_partial(self):
        status = calculate_run_status(
            [BackupAttempt.Status.SUCCESS, BackupAttempt.Status.FAILED]
        )

        self.assertEqual(status, BackupRun.Status.PARTIAL)

    def test_all_failures_are_failed(self):
        status = calculate_run_status(
            [BackupAttempt.Status.FAILED, BackupAttempt.Status.SKIPPED]
        )

        self.assertEqual(status, BackupRun.Status.FAILED)


class OxidizedExecutionValidationTests(SimpleTestCase):
    def test_demo_device_cannot_be_sent_to_oxidized(self):
        device = Device(id=1, name="Demo switch", is_demo=True)

        with self.assertRaisesMessage(
            BackupWorkflowError,
            "Un dispositivo de demostración no puede enviarse a Oxidized.",
        ):
            _validate_device_for_oxidized(device)


class BackupApiTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_policy_list_requires_view_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.get("/api/backups/policies/")
        force_authenticate(request, user=user)

        response = policy_list(request)

        self.assertEqual(response.status_code, 403)

    @patch("backups.api_views.simulate_backup_run")
    @patch("backups.api_views.create_backup_run")
    @patch("backups.api_views.get_object_or_404")
    @patch("backups.api_views.settings.OXIDIZED_ENABLED", False)
    def test_demo_simulation_runs_without_oxidized(
        self,
        get_policy,
        create_run,
        simulate_run,
    ):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.execute_backuprun",
        )
        request = self.factory.post(
            "/api/backups/policies/1/runs/",
            {"mode": "simulation"},
            format="json",
        )
        force_authenticate(request, user=user)
        policy = SimpleNamespace(pk=1, is_active=True)
        get_policy.return_value = policy

        run = SimpleNamespace(
            pk=4,
            policy_id=1,
            policy=SimpleNamespace(name="[DEMO] Respaldo"),
            status="success",
            trigger_type="manual",
            summary="Simulación exitosa.",
            created_at=timezone.now(),
            started_at=timezone.now(),
            finished_at=timezone.now(),
            attempts=Mock(),
        )
        run.attempts.select_related.return_value.all.return_value = []
        create_run.return_value = run
        simulate_run.return_value = run

        response = create_policy_run(request, policy_id=1)

        self.assertEqual(response.status_code, 201)
        create_run.assert_called_once_with(policy, user, simulation=True)
        simulate_run.assert_called_once_with(run)
        self.assertEqual(response.data["run"]["id"], 4)

    def test_cron_schedule_requires_expression_at_the_api_boundary(self):
        serializer = BackupScheduleInputSerializer(
            data={
                "frequency": BackupSchedule.Frequency.CRON,
                "cron_expression": " ",
                "timezone": "America/Lima",
            }
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("cron_expression", serializer.errors)
