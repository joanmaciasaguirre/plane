# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from .base import BaseSerializer
from plane.db.models import IssueType, ProjectIssueType


def validate_project_issue_type(issue_type, project_id, current_type_id=None):
    """Raise unless ``issue_type`` is enabled in the project. A work item may keep the type it already has."""
    if issue_type is None or issue_type.id == current_type_id:
        return
    if not ProjectIssueType.objects.filter(
        project_id=project_id, issue_type=issue_type, issue_type__is_active=True
    ).exists():
        raise serializers.ValidationError("Type is not valid please pass a valid type_id")


class IssueTypeSerializer(BaseSerializer):
    class Meta:
        model = IssueType
        fields = [
            "id",
            "workspace",
            "name",
            "description",
            "logo_props",
            "is_epic",
            "is_default",
            "is_active",
            "level",
        ]
        read_only_fields = ["id", "workspace", "is_default"]


class ProjectIssueTypeSerializer(BaseSerializer):
    issue_type_detail = IssueTypeSerializer(source="issue_type", read_only=True)

    class Meta:
        model = ProjectIssueType
        fields = ["id", "project", "issue_type", "issue_type_detail", "level", "is_default"]
        read_only_fields = ["id", "project", "is_default"]

    def get_fields(self):
        fields = super().get_fields()
        # The type is chosen when it is enabled, not changed afterwards.
        if self.instance is not None:
            fields["issue_type"].read_only = True
        return fields

    def validate_issue_type(self, issue_type):
        if issue_type.workspace.slug != self.context.get("slug") or not issue_type.is_active:
            raise serializers.ValidationError("Type is not valid please pass a valid issue_type")
        return issue_type
