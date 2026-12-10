/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React from "react";
import { observer } from "mobx-react";
// plane imports
import { EntityDetailWidgetSection } from "@plane/blocks/entity-detail";
import { useTranslation } from "@plane/i18n";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// local imports
import { WorklogsCollapsibleContent } from "./content";
import { WorklogActionButton } from "./quick-action-button";
import { useIsCurrentUserAssignee } from "./helper";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  disabled?: boolean;
};

export const WorklogsCollapsible = observer(function WorklogsCollapsible(props: Props) {
  const { workspaceSlug, projectId, issueId, disabled = false } = props;
  const { t } = useTranslation();
  const {
    openWidgets,
    toggleOpenWidget,
    worklog: { getWorklogsByIssueId },
  } = useIssueDetail();
  const isAssignee = useIsCurrentUserAssignee(issueId);

  const isCollapsibleOpen = openWidgets.includes("worklogs");
  const worklogCount = getWorklogsByIssueId(issueId)?.length ?? 0;

  return (
    <EntityDetailWidgetSection
      title={t("worklog.label")}
      count={worklogCount}
      isOpen={isCollapsibleOpen}
      onToggle={() => toggleOpenWidget("worklogs")}
      actions={
        !disabled && isAssignee ? (
          <WorklogActionButton workspaceSlug={workspaceSlug} projectId={projectId} issueId={issueId} />
        ) : undefined
      }
    >
      <WorklogsCollapsibleContent
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        issueId={issueId}
        disabled={disabled}
      />
    </EntityDetailWidgetSection>
  );
});
