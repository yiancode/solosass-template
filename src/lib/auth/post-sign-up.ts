export function getPostSignUpDestination(emailVerificationEnabled: boolean) {
  return emailVerificationEnabled ? null : "/dashboard";
}
