export function isInstitutionalDirector(context: { profile: { jobTitle: string | null }; roles: Array<{ module: string }> }) {
  return /^\s*directora?\b/i.test(context.profile.jobTitle ?? "")
    && context.roles.some((role) => role.module === "sigem" || role.module === "health");
}
