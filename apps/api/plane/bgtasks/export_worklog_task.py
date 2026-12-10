# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
from typing import List
from uuid import UUID

# Third party imports
from celery import shared_task

# Module imports
from plane.db.models import ExporterHistory, IssueWorklog
from plane.utils.exception_logger import log_exception
from plane.utils.porters.exporter import DataExporter
from plane.utils.porters.serializers.worklog import IssueWorklogExportSerializer
from .export_task import create_zip_file, upload_to_s3


@shared_task
def issue_worklog_export_task(
    provider: str,
    workspace_id: UUID,
    project_ids: List[str],
    token_id: str,
    multiple: bool,
    slug: str,
):
    """
    Export worklogs (time-tracking entries) from the workspace.
    provider (str): The provider to export the worklogs to csv | json | xlsx.
    token_id (str): The export object token id.
    multiple (bool): Whether to export the worklogs to multiple files per project.
    """
    try:
        exporter_instance = ExporterHistory.objects.get(token=token_id)
        exporter_instance.status = "processing"
        exporter_instance.save(update_fields=["status"])

        # Only the requester's own projects - worklogs aren't guest-restricted beyond that.
        workspace_worklogs = IssueWorklog.objects.filter(
            workspace_id=workspace_id,
            project_id__in=project_ids,
            project__project_projectmember__member=exporter_instance.initiated_by_id,
            project__project_projectmember__is_active=True,
        ).select_related("issue", "issue__project", "project", "logged_by")

        try:
            exporter = DataExporter(IssueWorklogExportSerializer, format_type=provider)
        except ValueError as e:
            exporter_instance.status = "failed"
            exporter_instance.reason = str(e)
            exporter_instance.save(update_fields=["status", "reason"])
            return

        files = []
        if multiple:
            for project_id in project_ids:
                project_worklogs = workspace_worklogs.filter(project_id=project_id)
                export_filename = f"{slug}-worklogs-{project_id}"
                filename, content = exporter.export(export_filename, project_worklogs)
                files.append((filename, content))
        else:
            export_filename = f"{slug}-worklogs-{workspace_id}"
            filename, content = exporter.export(export_filename, workspace_worklogs)
            files.append((filename, content))

        zip_buffer = create_zip_file(files)
        upload_to_s3(zip_buffer, workspace_id, token_id, slug)

    except Exception as e:
        exporter_instance = ExporterHistory.objects.get(token=token_id)
        exporter_instance.status = "failed"
        exporter_instance.reason = str(e)
        exporter_instance.save(update_fields=["status", "reason"])
        log_exception(e)
        return
