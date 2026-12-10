# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views import ProjectWorklogReportEndpoint, WorkspaceWorklogReportEndpoint

urlpatterns = [
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/worklogs/report/",
        ProjectWorklogReportEndpoint.as_view(),
        name="project-worklog-report",
    ),
    path(
        "workspaces/<str:slug>/worklogs/report/",
        WorkspaceWorklogReportEndpoint.as_view(),
        name="workspace-worklog-report",
    ),
]
