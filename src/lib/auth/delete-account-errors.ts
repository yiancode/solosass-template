/**
 * Error codes the account deletion hooks return, so the Settings page can explain them.
 * Kept free of server imports because the client component reads them.
 */
export const DELETE_ACCOUNT_ERRORS = {
  /** The user is the only owner of a workspace that has other members */
  lastWorkspaceOwner: "LAST_WORKSPACE_OWNER",
  /** A renewing subscription could not be canceled at the gateway */
  subscriptionCancelFailed: "SUBSCRIPTION_CANCEL_FAILED",
} as const;
