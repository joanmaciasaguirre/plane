/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { useSWRConfig } from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Badge } from "@makeplane/propel/components/badge";
import { Button } from "@makeplane/propel/components/button";
import { Checkbox } from "@makeplane/propel/components/checkbox";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
import { InputField } from "@makeplane/propel/components/input-field";
import { Switch } from "@makeplane/propel/components/switch";
import { DeleteOutline, LayerStackOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { Loader } from "@plane/blocks/skeleton";
import type { TIssueType } from "@plane/types";
// components
import { SettingsBoxedControlItem } from "@/components/settings/boxed-control-item";
// hooks
import {
  projectIssueTypesKey,
  useProjectIssueTypes,
  useWorkspaceIssueTypes,
  workspaceIssueTypesKey,
} from "@/hooks/use-issue-types";
// services
import { issueTypeService } from "@/services/issue-type.service";

type Props = {
  workspaceSlug: string;
  projectId: string;
  /** Project admins choose which types the project uses. */
  canManageProject: boolean;
  /** Types belong to the workspace, so only its admins create and delete them. */
  canManageWorkspace: boolean;
};

const getErrorCode = (error: unknown) =>
  error && typeof error === "object" && "code" in error ? error.code : undefined;

export function ProjectSettingsIssueTypeList(props: Props) {
  const { workspaceSlug, projectId, canManageProject, canManageWorkspace } = props;
  const { t } = useTranslation();
  const { mutate } = useSWRConfig();
  // state
  const [isEnableDialogOpen, setIsEnableDialogOpen] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIsEpic, setNewIsEpic] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [togglingTypeId, setTogglingTypeId] = useState<string | null>(null);
  const [typeToDelete, setTypeToDelete] = useState<TIssueType | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  // data
  const { data: workspaceTypes } = useWorkspaceIssueTypes(workspaceSlug);
  const { data: projectTypes } = useProjectIssueTypes(workspaceSlug, projectId);

  const revalidate = () =>
    Promise.all([
      mutate(workspaceIssueTypesKey(workspaceSlug)),
      mutate(projectIssueTypesKey(workspaceSlug, projectId)),
    ]);

  const showError = (message: string) => setToast({ type: "error", title: t("toast.error"), message });
  const showSuccess = (message: string) => setToast({ type: "success", title: t("toast.success"), message });

  const handleEnable = async () => {
    setIsEnabling(true);
    try {
      await issueTypeService.enableIssueTypesForProject(workspaceSlug, projectId);
      await revalidate();
      setIsEnableDialogOpen(false);
    } catch {
      showError(t("common.something_went_wrong"));
    } finally {
      setIsEnabling(false);
    }
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setIsCreating(true);
    try {
      const createdType = await issueTypeService.createWorkspaceIssueType(workspaceSlug, { name, is_epic: newIsEpic });
      await issueTypeService.enableProjectIssueType(workspaceSlug, projectId, createdType.id);
      setNewName("");
      setNewIsEpic(false);
      showSuccess(t("work_item_types.create.toast.success.message"));
    } catch (error) {
      showError(
        getErrorCode(error) === "WORK_ITEM_TYPE_NAME_ALREADY_EXISTS"
          ? t("work_item_types.create.toast.error.message.conflict", { name })
          : t("work_item_types.create.toast.error.message.default")
      );
    } finally {
      await revalidate();
      setIsCreating(false);
    }
  };

  const handleToggle = async (issueType: TIssueType) => {
    const projectType = projectTypes?.find((item) => item.issue_type === issueType.id);
    setTogglingTypeId(issueType.id);
    try {
      if (projectType) await issueTypeService.disableProjectIssueType(workspaceSlug, projectId, projectType.id);
      else await issueTypeService.enableProjectIssueType(workspaceSlug, projectId, issueType.id);
      showSuccess(t("work_item_types.update.toast.success.message", { name: issueType.name }));
    } catch {
      showError(t("work_item_types.update.toast.error.message.default"));
    } finally {
      await revalidate();
      setTogglingTypeId(null);
    }
  };

  const handleDelete = async () => {
    if (!typeToDelete) return;
    setIsDeleting(true);
    try {
      await issueTypeService.deleteWorkspaceIssueType(workspaceSlug, typeToDelete.id);
      showSuccess(t("work_item_types.settings.item_delete_confirmation.toast.success.message"));
    } catch (error) {
      showError(
        getErrorCode(error) === "WORK_ITEM_TYPE_HAS_WORK_ITEMS"
          ? t(
              "work_item_types.settings.item_delete_confirmation.errors.cannot_delete_work_item_type_with_associated_work_items"
            )
          : t("work_item_types.settings.item_delete_confirmation.toast.error.message")
      );
    } finally {
      await revalidate();
      setIsDeleting(false);
      setTypeToDelete(null);
    }
  };

  if (!workspaceTypes || !projectTypes) {
    return (
      <Loader className="flex flex-col gap-3">
        <Loader.Item height="64px" width="100%" />
        <Loader.Item height="64px" width="100%" />
      </Loader>
    );
  }

  if (projectTypes.length === 0) {
    return (
      <>
        <SettingsBoxedControlItem
          icon={<Icon icon={LayerStackOutline} />}
          title={t("work_item_types.empty_state.enable.title")}
          description={t("work_item_types.settings.types.description")}
          control={
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              disabled={!canManageProject}
              onClick={() => setIsEnableDialogOpen(true)}
              label={t("work_item_types.empty_state.enable.primary_button.text")}
            />
          }
        />
        <ConfirmDialog
          variant="primary"
          isOpen={isEnableDialogOpen}
          handleClose={() => setIsEnableDialogOpen(false)}
          handleSubmit={handleEnable}
          isSubmitting={isEnabling}
          title={t("work_item_types.empty_state.enable.confirmation.title")}
          content={t("work_item_types.empty_state.enable.confirmation.description")}
          primaryButtonText={{
            default: t("work_item_types.empty_state.enable.confirmation.button.default"),
            loading: t("work_item_types.empty_state.enable.confirmation.button.loading"),
          }}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {canManageProject && canManageWorkspace && (
        <form
          className="flex flex-wrap items-end gap-4 rounded-lg border border-subtle bg-layer-2 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleCreate();
          }}
        >
          <div className="min-w-60 grow">
            <InputField
              size="lg"
              orientation="vertical"
              label={t("work_item_types.create.title")}
              value={newName}
              maxLength={255}
              onChange={(event) => setNewName(event.target.value)}
              placeholder={t("work_item_types.create_update.form.name.placeholder")}
            />
          </div>
          <label className="mb-2 flex items-center gap-2 text-body-sm-regular text-secondary">
            <Checkbox checked={newIsEpic} onCheckedChange={(checked) => setNewIsEpic(checked === true)} />
            {t("work_item_types.create_update.form.is_epic.label")}
          </label>
          <Button
            type="submit"
            variant="primary"
            size="md"
            stretch="auto"
            disabled={!newName.trim()}
            loading={isCreating}
            label={t("work_item_types.create.button")}
          />
        </form>
      )}

      {workspaceTypes.map((issueType) => {
        const projectType = projectTypes.find((item) => item.issue_type === issueType.id);
        const isProjectDefault = !!projectType?.is_default;
        return (
          <SettingsBoxedControlItem
            key={issueType.id}
            icon={<Icon icon={LayerStackOutline} />}
            title={issueType.name}
            titleAccessory={
              issueType.is_epic || isProjectDefault ? (
                <div className="flex items-center gap-1.5">
                  {issueType.is_epic && <Badge variant="neutral" size="xs" label={t("common.epic")} />}
                  {isProjectDefault && <Badge variant="brand" size="xs" label={t("common.default")} />}
                </div>
              ) : undefined
            }
            description={issueType.description || undefined}
            control={
              <div className="flex items-center gap-3">
                <Switch
                  size="sm"
                  checked={!!projectType}
                  onCheckedChange={() => void handleToggle(issueType)}
                  disabled={!canManageProject || isProjectDefault || togglingTypeId === issueType.id}
                  aria-label={issueType.name}
                />
                {canManageWorkspace && !issueType.is_default && !isProjectDefault && (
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
        handleSubmit={handleDelete}
        isSubmitting={isDeleting}
        title={t("work_item_types.settings.item_delete_confirmation.title")}
        content={t("work_item_types.settings.item_delete_confirmation.description")}
      />
    </div>
  );
}
