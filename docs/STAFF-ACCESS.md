# Staff access

Use the [separate verification page](https://www.kinsesogroups.co.uk/login/staff) with your registered email, password and a fresh code. Enrolled team members must complete MFA even in Member mode. Select your name to switch between assigned roles without signing out. Higher access requires a new authenticator code. Lower access takes effect without another code. Switching between Staff and Administrator does not extend the 30-minute work session. The choice applies to this browser session. Reload other open tabs to refresh their views.

| Sign in as | Access |
|---|---|
| Member | Personal services and your own support conversations |
| Staff | Support inbox and ticket handling |
| Administrator | Staff access and operational controls including reporting and management tools |
| Administrator with a chief grant | Administrator plus staff invitations, suspension, role approval and removal |

Only assign support to someone authorised to read customer tickets. The presets are cumulative. They do not support arbitrary per-module permissions. Role management is unavailable to ordinary administrators.

## First chief

1. The deployment owner must independently verify the intended existing administrator and their MFA enrolment. Never use a display name or email alone as proof.
2. In Administrator mode, open [Member and staff access](https://www.kinsesogroups.co.uk/admin#members) and expand **Set up the first chief administrator**. Use the account reference shown privately there. Do not send it to support.
3. As deployment owner, open [Vercel environment variables](https://vercel.com/kingsley-iziegbe-agbeso-s-projects/kinseso-vision/settings/environment-variables). Set KINSESO_CHIEF_REF to that exact reference for Production only. Keep it sensitive. It does not confer administrator status on an ordinary account. Preview references are different.
4. Redeploy the reviewed main revision, sign out and sign back in as Administrator. Check the account menu for Chief administrator. Test a separate enrolled administrator is denied role management. If setup is unavailable, verify the existing administrator mapping and MFA with the deployment owner. Never disable MFA or send keys or codes.
5. Keep the original chief protected. Before rotating the deployment setting, review delegated grants. Changing the setting alone does not revoke them.

## Delegate

Have the person register their own account and confirm the email. Verify their identity and duties independently. Look up the exact registered address under Member and staff access. Review the account, choose Invite to support and type the requested confirmation. No invitation email is sent. They sign in as a member, open [staff setup](https://www.kinsesogroups.co.uk/staff-setup) and enrol their authenticator themselves. This grants access to the support inbox on staff sign-in.

For a higher level, look the person up again after enrolment. Select Approve administrator or Approve chief administrator and type the requested confirmation. Review the access history. For a change of duties use Limit to support or Remove staff access. Each change ends prior sessions on revalidation. Review any chiefs or administrators a departing chief has appointed. Environment-managed accounts require deployment-owner review.
