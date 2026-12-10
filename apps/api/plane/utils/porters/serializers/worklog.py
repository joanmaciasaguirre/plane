# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from plane.app.serializers import IssueWorklogSerializer


class IssueWorklogExportSerializer(IssueWorklogSerializer):
    """Export-optimized serializer that flattens FKs into human-readable columns."""

    project_name = serializers.CharField(source="project.name", read_only=True, default="")
    project_identifier = serializers.CharField(source="project.identifier", read_only=True, default="")
    issue_identifier = serializers.SerializerMethodField()
    issue_name = serializers.CharField(source="issue.name", read_only=True, default="")
    logged_by_name = serializers.CharField(source="logged_by.full_name", read_only=True, default="")

    class Meta(IssueWorklogSerializer.Meta):
        fields = [
            "project_name",
            "project_identifier",
            "issue_identifier",
            "issue_name",
            "logged_by_name",
            "hours",
            "logged_date",
            "description",
            "created_at",
        ]

    def get_issue_identifier(self, obj):
        project = obj.issue.project
        return f"{project.identifier}-{obj.issue.sequence_id}" if project else str(obj.issue.sequence_id)
