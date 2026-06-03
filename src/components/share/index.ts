/**
 * Public facade for the share UI components.
 *
 * Re-exports `ShareDialog` and its `ShareDialogProps` type.
 * The dialog lives in core because the share preview UX (toggles, size estimate,
 * copy-to-clipboard flow) is part of the free, auditable experience.
 * The actual POST call is parameterized via `apiBaseUrl` so beaverscan-app
 * can point it at its own backend without modifying this component.
 */
export { ShareDialog } from "./ShareDialog";
export type { ShareDialogProps } from "./ShareDialog";
