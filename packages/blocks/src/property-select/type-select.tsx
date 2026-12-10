/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { LayerStackOutline } from "@makeplane/propel/icons";
import type { TPaginatedResponse } from "@plane/types";
// local imports
import type { SelectPaginationParams, SelectTooltip, SelectVariant } from "../select/types";
import { Select } from "../select/select";

/** Minimal work item type shape the dropdown needs. */
export type TypeOption = {
  id: string;
  name: string;
};

export type TypeSelectProps = {
  /** Resolves the work item types the project uses, once per open. */
  getValues: (params: SelectPaginationParams) => Promise<TPaginatedResponse<TypeOption[]>>;
  /** Selected work item type as a full object, or `null` when none. */
  value: TypeOption | null;
  /** Emits the next work item type id. */
  onChange: (id: string) => void;
  variant: SelectVariant;
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  className?: string;
  tooltip?: SelectTooltip;
  /** Tab order of the trigger, for forms that sequence focus explicitly (e.g. the work item create modal). */
  tabIndex?: number;
  /** Value-agnostic e2e selector, set on the trigger as `data-testid`. */
  testId?: string;
};

/** Presentational, data-source-agnostic work item type picker built on the generic single-select `Select`. */
export function TypeSelect(props: TypeSelectProps) {
  const {
    getValues,
    value,
    onChange,
    disabled = false,
    placeholder = "",
    searchPlaceholder,
    variant,
    className,
    tooltip,
    tabIndex,
    testId,
  } = props;

  return (
    <Select<TypeOption>
      infinite
      getValues={getValues}
      value={value}
      onChange={onChange}
      disabled={disabled}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      getOptionValue={(type) => type.id}
      getOptionLabel={(type) => type.name}
      getOptionIcon={() => <LayerStackOutline className="size-4 shrink-0 text-primary" />}
    >
      <Select.Trigger<TypeOption>
        disabled={disabled}
        variant={variant}
        tabIndex={tabIndex}
        className={className}
        prependIcon={<LayerStackOutline />}
        label={(types) => types[0]?.name ?? placeholder}
        tooltip={tooltip}
        data-testid={testId}
      >
        {(types) => <span className="min-w-0 grow truncate text-left">{types[0]?.name ?? placeholder}</span>}
      </Select.Trigger>
    </Select>
  );
}
