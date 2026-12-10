/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React, { useEffect } from "react";
import { observer } from "mobx-react";
import { Avatar } from "@makeplane/propel/components/avatar";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
import { DeleteOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import { getFileURL } from "@plane/utils";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useUser } from "@/hooks/store/user";
// local imports
import { formatLoggedHours, useWorklogOperations } from "./helper";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  disabled: boolean;
};

export const WorklogsCollapsibleContent = observer(function WorklogsCollapsibleContent(props: Props) {
  const { workspaceSlug, projectId, issueId, disabled } = props;
  const { t } = useTranslation();
  const { data: currentUser } = useUser();
  const {
    worklog: { fetchWorklogs, getWorklogsByIssueId, getWorklogById },
  } = useIssueDetail();
  const { remove } = useWorklogOperations(workspaceSlug, projectId, issueId);

  useEffect(() => {
    if (workspaceSlug && projectId && issueId) {
      fetchWorklogs(workspaceSlug, projectId, issueId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceSlug, projectId, issueId]);

  const worklogIds = getWorklogsByIssueId(issueId) ?? [];

  if (worklogIds.length === 0) {
    return <p className="text-sm px-1 py-2 text-secondary">{t("worklog.empty_state")}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {worklogIds.map((worklogId) => {
        const worklog = getWorklogById(worklogId);
        if (!worklog) return null;
        const canRemove = !disabled && worklog.created_by === currentUser?.id;
        return (
          <div key={worklogId} className="flex items-start justify-between gap-2 rounded-md px-1 py-1.5">
            <div className="flex min-w-0 items-start gap-2">
              <Avatar
                src={getFileURL(worklog.logged_by_detail?.avatar_url)}
                alt={worklog.logged_by_detail?.display_name}
                fallback={worklog.logged_by_detail?.display_name?.[0]?.toUpperCase()}
                size="xs"
              />
              <div className="flex min-w-0 flex-col">
                <div className="text-sm flex items-center gap-1.5">
                  <span className="font-medium text-primary">{worklog.logged_by_detail?.display_name}</span>
                  <span className="text-secondary">{t("worklog.logged")}</span>
                  <span className="font-medium text-primary">{formatLoggedHours(worklog.hours)}</span>
                  <span className="text-secondary">{t("worklog.on")}</span>
                  <span className="text-secondary">{worklog.logged_date}</span>
                </div>
                {worklog.description && <p className="text-xs text-secondary">{worklog.description}</p>}
              </div>
            </div>
            {canRemove && (
              <IconButton
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t("common.remove")}
                onClick={() => remove(worklogId)}
                icon={<Icon icon={DeleteOutline} />}
              />
            )}
          </div>
        );
      })}
    </div>
  );
});
