/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { TypeSelect as TypeSelectBlock } from "@plane/blocks/property-select";
import type { TypeOption } from "@plane/blocks/property-select";
import type { SelectPaginationParams, SelectTooltip, SelectTooltipOverride, SelectVariant } from "@plane/blocks/select";
import { useTranslation } from "@plane/i18n";
import type { TPaginatedResponse, TProjectIssueType } from "@plane/types";
// services
import { issueTypeService } from "@/services/issue-type.service";

type TypeSelectWebProps = {
  /** Project whose enabled work item types are offered. */
  projectId: string | undefined;
  /** Current work item type id (`null` / `undefined` when none). */
  value: string | null | undefined;
  /** Emits the next work item type id. */
  onChange: (typeId: string) => void;
  variant: SelectVariant;
  disabled?: boolean;
  placeholder?: string;
  onClose?: () => void;
  className?: string;
  tooltip?: SelectTooltip;
  testId?: string;
  tabIndex?: number;
};

const toOption = (projectIssueType: TProjectIssueType): TypeOption => ({
  id: projectIssueType.issue_type,
  name: projectIssueType.issue_type_detail?.name ?? "",
  isEpic: projectIssueType.issue_type_detail?.is_epic,
});

/**
 * Web binding for the presentational `TypeSelect` block. Resolves the project's enabled work item
 * types from `workspaces/:slug/projects/:projectId/issue-types/` (fetched once per project via SWR,
 * lazily - like the other property selects in this modal) and maps the selected id to a `TypeOption`.
 */
export function TypeSelect(props: TypeSelectWebProps) {
  const { projectId, value, onChange, variant, disabled, placeholder, onClose, className, tooltip, testId, tabIndex } =
    props;
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();

  const { data: projectIssueTypes } = useSWR(
    workspaceSlug && projectId ? `PROJECT_ISSUE_TYPES_${workspaceSlug}_${projectId}` : null,
    workspaceSlug && projectId ? () => issueTypeService.getProjectIssueTypes(workspaceSlug.toString(), projectId) : null
  );

  const resolvedTooltip = useMemo<SelectTooltipOverride | undefined>(() => {
    if (!tooltip) return undefined;
    const override = typeof tooltip === "object" ? tooltip : undefined;
    return {
      heading: override?.heading ?? t("issue_type.label", { count: 1 }),
      emptyContent: override?.emptyContent ?? t("common.none"),
    };
  }, [tooltip, t]);

  const getValues = useCallback(
    async ({ search }: SelectPaginationParams): Promise<TPaginatedResponse<TypeOption[]>> => {
      const query = search?.trim().toLowerCase();
      const results = (projectIssueTypes ?? [])
        .filter((pit) => pit.issue_type_detail?.is_active)
        .map(toOption)
        .filter((option) => !query || option.name.toLowerCase().includes(query));
      return { results, next_page_results: false };
    },
    [projectIssueTypes]
  );

  const selected = useMemo(() => {
    if (!value || !projectIssueTypes) return null;
    const match = projectIssueTypes.find((pit) => pit.issue_type === value);
    return match ? toOption(match) : null;
  }, [value, projectIssueTypes]);

  return (
    <TypeSelectBlock
      getValues={getValues}
      value={selected}
      onChange={onChange}
      variant={variant}
      disabled={disabled}
      placeholder={placeholder ?? t("issue_type.label", { count: 1 })}
      onClose={onClose}
      className={className}
      tooltip={resolvedTooltip}
      testId={testId}
      tabIndex={tabIndex}
    />
  );
}
