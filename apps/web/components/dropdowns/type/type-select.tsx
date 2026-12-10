/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo } from "react";
// plane imports
import { TypeSelect as TypeSelectBlock } from "@plane/blocks/property-select";
import type { TypeOption } from "@plane/blocks/property-select";
import type { SelectPaginationParams, SelectTooltip, SelectTooltipOverride, SelectVariant } from "@plane/blocks/select";
import { useTranslation } from "@plane/i18n";
import type { TIssueType, TPaginatedResponse } from "@plane/types";
// hooks
import { useProjectIssueTypes, useWorkspaceIssueTypes } from "@/hooks/use-issue-types";

type TypeSelectWebProps = {
  workspaceSlug: string;
  /** Project whose enabled work item types are offered. */
  projectId: string;
  /** Current work item type id (`null` / `undefined` when none). */
  value: string | null | undefined;
  /** Emits the next work item type id. */
  onChange: (typeId: string) => void;
  variant: SelectVariant;
  /** Show the project's default type while there is no value, as it is what a new work item gets. */
  showDefault?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  tooltip?: SelectTooltip;
  testId?: string;
  tabIndex?: number;
};

const toOption = (issueType: TIssueType): TypeOption => ({ id: issueType.id, name: issueType.name });

/** Web binding for the presentational `TypeSelect` block. Renders nothing in a project without work item types. */
export function TypeSelect(props: TypeSelectWebProps) {
  const { workspaceSlug, projectId, value, showDefault = false, placeholder, tooltip, ...rest } = props;
  const { t } = useTranslation();

  const { data: projectIssueTypes } = useProjectIssueTypes(workspaceSlug, projectId);
  const projectIssueType = projectIssueTypes?.find((item) =>
    value ? item.issue_type === value : showDefault && item.is_default
  );
  // A work item keeps its type after the project stops using it, so that name comes from the workspace.
  const isTypeOutsideProject = !!value && !!projectIssueTypes && !projectIssueType;
  const { data: workspaceIssueTypes } = useWorkspaceIssueTypes(isTypeOutsideProject ? workspaceSlug : undefined);
  const selectedType =
    projectIssueType?.issue_type_detail ?? workspaceIssueTypes?.find((issueType) => issueType.id === value);

  const resolvedTooltip = useMemo<SelectTooltipOverride | undefined>(() => {
    if (!tooltip) return undefined;
    const override = typeof tooltip === "object" ? tooltip : undefined;
    return {
      heading: override?.heading ?? t("work_item_types.label"),
      emptyContent: override?.emptyContent ?? t("common.none"),
    };
  }, [tooltip, t]);

  const getValues = useCallback(
    async ({ search }: SelectPaginationParams): Promise<TPaginatedResponse<TypeOption[]>> => {
      const query = search?.trim().toLowerCase();
      const results = (projectIssueTypes ?? [])
        .filter((item) => item.issue_type_detail.is_active)
        .map((item) => toOption(item.issue_type_detail))
        .filter((option) => !query || option.name.toLowerCase().includes(query));
      return { results, next_page_results: false };
    },
    [projectIssueTypes]
  );

  if (!projectIssueTypes?.length) return null;

  return (
    <TypeSelectBlock
      getValues={getValues}
      value={selectedType ? toOption(selectedType) : null}
      placeholder={placeholder ?? t("work_item_types.label")}
      searchPlaceholder={t("common.search.label")}
      tooltip={resolvedTooltip}
      {...rest}
    />
  );
}
