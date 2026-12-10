/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import useSWR, { mutate } from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Badge } from "@makeplane/propel/components/badge";
import { Button } from "@makeplane/propel/components/button";
import { Checkbox } from "@makeplane/propel/components/checkbox";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
import { InputField } from "@makeplane/propel/components/input-field";
import { Switch } from "@makeplane/propel/components/switch";
import { DeleteOutline, LayersOutline } from "@makeplane/propel/icons";
import { setPromiseToast, setToast } from "@plane/blocks/toast";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { Loader } from "@plane/blocks/skeleton";
import type { TIssueType } from "@plane/types";
// components
import { SettingsBoxedControlItem } from "@/components/settings/boxed-control-item";
// services
import { issueTypeService } from "@/services/issue-type.service";

type Props = {
  workspaceSlug: string;
  projectId: string;
  disabled?: boolean;
};

const workspaceTypesKey = (workspaceSlug: string) => `WORKSPACE_ISSUE_TYPES_${workspaceSlug}`;
const projectTypesKey = (workspaceSlug: string, projectId: string) =>
  `PROJECT_ISSUE_TYPES_${workspaceSlug}_${projectId}`;

export function ProjectSettingsIssueTypeList(props: Props) {
  const { workspaceSlug, projectId, disabled = false } = props;
  const { t } = useTranslation();
  // state
  const [newName, setNewName] = useState("");
  const [newIsEpic, setNewIsEpic] = useState(false);
  const [creating, setCreating] = useState(false);
  const [typeToDelete, setTypeToDelete] = useState<TIssueType | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: workspaceTypes, isLoading } = useSWR(workspaceTypesKey(workspaceSlug), () =>
    issueTypeService.getWorkspaceIssueTypes(workspaceSlug)
  );
  const { data: projectTypes } = useSWR(projectTypesKey(workspaceSlug, projectId), () =>
    issueTypeService.getProjectIssueTypes(workspaceSlug, projectId)
  );

  const revalidate = () => {
    mutate(workspaceTypesKey(workspaceSlug));
    mutate(projectTypesKey(workspaceSlug, projectId));
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const createdType = await issueTypeService.createWorkspaceIssueType(workspaceSlug, {
        name,
        is_epic: newIsEpic,
      });
      await issueTypeService.enableProjectIssueType(workspaceSlug, projectId, createdType.id);
      setNewName("");
      setNewIsEpic(false);
      revalidate();
    } catch {
      setToast({ type: "error", title: t("error"), message: t("issue_type.create_error") });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleEnabled = (issueType: TIssueType, enabled: boolean) => {
    const projectIssueType = projectTypes?.find((pit) => pit.issue_type === issueType.id);
    const promise = enabled
      ? issueTypeService.enableProjectIssueType(workspaceSlug, projectId, issueType.id)
      : projectIssueType
        ? issueTypeService.disableProjectIssueType(workspaceSlug, projectId, projectIssueType.id)
        : Promise.resolve();

    setPromiseToast(promise.then(revalidate), {
      loading: t("common.updating"),
      success: { title: t("common.success"), message: () => t("common.updated_successfully") },
      error: { title: t("error"), message: () => t("issue_type.update_error") },
    });
  };

  const handleConfirmDelete = async () => {
    if (!typeToDelete) return;
    setDeleting(true);
    try {
      await issueTypeService.deleteWorkspaceIssueType(workspaceSlug, typeToDelete.id);
      revalidate();
      setTypeToDelete(null);
    } catch {
      setToast({ type: "error", title: t("error"), message: t("issue_type.delete_error") });
    } finally {
      setDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <Loader className="flex flex-col gap-3">
        <Loader.Item height="64px" width="100%" />
        <Loader.Item height="64px" width="100%" />
      </Loader>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!disabled && (
        <div className="flex items-end gap-2 rounded-lg border border-subtle bg-layer-2 p-4">
          <InputField
            size="lg"
            orientation="vertical"
            label={t("issue_type.name_placeholder")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("issue_type.name_placeholder")}
          />
          <label className="mb-2 flex items-center gap-2 text-body-sm-regular text-secondary">
            <Checkbox checked={newIsEpic} onCheckedChange={(checked) => setNewIsEpic(checked === true)} />
            {t("issue_type.epic_checkbox_label")}
          </label>
          <Button variant="primary" size="md" disabled={!newName.trim() || creating} onClick={handleCreate}>
            {t("issue_type.new_type")}
          </Button>
        </div>
      )}

      {(workspaceTypes ?? []).map((issueType) => {
        const projectIssueType = projectTypes?.find((pit) => pit.issue_type === issueType.id);
        const enabled = Boolean(projectIssueType);
        return (
          <SettingsBoxedControlItem
            key={issueType.id}
            icon={<Icon icon={LayersOutline} />}
            title={issueType.name}
            titleAccessory={
              <div className="flex items-center gap-1.5">
                {issueType.is_epic && <Badge variant="neutral" size="xs" label={t("issue_type.epic_badge")} />}
                {issueType.is_default && <Badge variant="brand" size="xs" label={t("issue_type.default_badge")} />}
              </div>
            }
            description={issueType.description || undefined}
            control={
              <div className="flex items-center gap-3">
                <Switch
                  size="sm"
                  checked={enabled}
                  onCheckedChange={(checked) => handleToggleEnabled(issueType, checked)}
                  disabled={disabled || issueType.is_default}
                  aria-label={t("issue_type.enabled_for_project")}
                />
                {!issueType.is_default && !disabled && (
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t("common.actions.delete")}
                    icon={<Icon icon={DeleteOutline} />}
                    onClick={() => setTypeToDelete(issueType)}
                  />
                )}
              </div>
            }
          />
        );
      })}

      <ConfirmDialog
        isOpen={!!typeToDelete}
        handleClose={() => setTypeToDelete(null)}
        handleSubmit={handleConfirmDelete}
        isSubmitting={deleting}
        title={t("issue_type.delete_confirm_title")}
        content={<>{t("issue_type.delete_confirm_description", { name: typeToDelete?.name ?? "" })}</>}
      />
    </div>
  );
}
