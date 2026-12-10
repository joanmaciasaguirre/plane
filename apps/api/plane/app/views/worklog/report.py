# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db.models import Sum
from django.utils.dateparse import parse_date

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import allow_permission, ROLE
from plane.app.views.base import BaseAPIView
from plane.db.models import IssueWorklog, User, Issue

# Maps the `group_by` query param to the ORM field the aggregation is grouped on.
GROUP_BY_FIELD = {"user": "logged_by_id", "day": "logged_date", "issue": "issue_id"}


def _apply_date_range(queryset, params):
    start_date = parse_date(params.get("start_date", "") or "")
    end_date = parse_date(params.get("end_date", "") or "")
    if start_date:
        queryset = queryset.filter(logged_date__gte=start_date)
    if end_date:
        queryset = queryset.filter(logged_date__lte=end_date)
    return queryset


def _build_details(group_by, keys):
    """Small side-payload of display fields for the dimension values in `data`,
    so the frontend doesn't need a second round trip to render names/avatars."""
    keys = [key for key in keys if key is not None]
    if not keys:
        return []
    if group_by == "user":
        return list(User.objects.filter(id__in=keys).values("id", "display_name", "first_name", "last_name", "avatar"))
    if group_by == "issue":
        return list(
            Issue.objects.filter(id__in=keys).values("id", "name", "sequence_id", "project_id", "project__identifier")
        )
    return []


def _aggregate(queryset, group_by):
    field = GROUP_BY_FIELD.get(group_by, GROUP_BY_FIELD["user"])
    rows = list(queryset.values(field).annotate(total_hours=Sum("hours")).order_by(field))
    details = _build_details(group_by, [row[field] for row in rows])
    return {
        "group_by": group_by,
        "data": [{"key": row[field], "total_hours": row["total_hours"]} for row in rows],
        "details": details,
    }


class ProjectWorklogReportEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="PROJECT")
    def get(self, request, slug, project_id):
        group_by = request.GET.get("group_by", "user")
        if group_by not in GROUP_BY_FIELD:
            return Response(
                {"error": f"group_by must be one of {list(GROUP_BY_FIELD.keys())}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        queryset = IssueWorklog.objects.filter(workspace__slug=slug, project_id=project_id)
        queryset = _apply_date_range(queryset, request.GET)
        return Response(_aggregate(queryset, group_by), status=status.HTTP_200_OK)


class WorkspaceWorklogReportEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def get(self, request, slug):
        group_by = request.GET.get("group_by", "user")
        if group_by not in GROUP_BY_FIELD:
            return Response(
                {"error": f"group_by must be one of {list(GROUP_BY_FIELD.keys())}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Only aggregate worklogs from projects the requesting user is an active member of -
        # same visibility rule AnalyticsEndpoint applies to issues.
        queryset = IssueWorklog.objects.filter(
            workspace__slug=slug,
            project__project_projectmember__member=request.user,
            project__project_projectmember__is_active=True,
        ).distinct()

        project_id = request.GET.get("project_id")
        if project_id:
            queryset = queryset.filter(project_id=project_id)

        queryset = _apply_date_range(queryset, request.GET)
        return Response(_aggregate(queryset, group_by), status=status.HTTP_200_OK)
