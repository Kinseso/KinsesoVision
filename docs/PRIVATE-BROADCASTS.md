# Calls and private live sessions

Sign in, set up your Social Hub creator profile and accept a friend request. All participants should open [Calls and private broadcasts](https://www.kinsesogroups.co.uk/trust/creators?view=live). Camera rehearsal is only a preview.

* On the updated development build, keep the Social Hub feed open on both devices. Under **Call a friend**, only the caller presses **Voice call** or **Video call** beside a friend. The recipient chooses **Answer** or **Decline** on the incoming alert. A closed or background tab cannot reliably receive invitations. For relay testing both devices must tick **Require a relay for this device** before the call.
* Either participant can press the red **End call** button at the lower left during a voice or video call. Mute only silences your microphone.
* For a private broadcast select **Go live with friends**, pick one to three friends, then **Start private broadcast**. Keep the host tab visible. Invitees have 90 seconds to select **Watch**. Watching alone does not open the microphone or camera.
* A connected viewer can choose **Request to join live** once per invitation. The host can approve one guest at a time. Requests and approvals each expire after 90 seconds. An approved viewer still needs to choose **Join with camera and microphone**. All invited viewers can see and hear that guest.
* Guests can mute, turn off their camera or leave the stage. Hosts can remove the guest. Both actions return the guest to watching. The host can select **End broadcast**. A viewer can select **Leave broadcast**. Connections expire after 30 minutes. There is no replay service.

Use trusted friends. Direct calls may reveal network addresses. No public discovery or anonymous join is supported. A participant could capture their screen outside the service.

## Operator checks

1. Use test profiles on separate devices and connections. Check the guest can withdraw consent, decline an invitation, stop capture and rejoin only by fresh invitation. Check the second viewer sees both participants and can hear both voices. Test headphones and browser playback permissions.
2. Test mobile Safari and Android Chrome in the foreground and after switching apps. Confirm behaviour with denied permissions, blocked UDP, NAT and network handoff. Host-side mixing needs canvas capture and Web Audio.
3. Direct connectivity depends on network policy. Validate relay cost, credentials and reachability before relying on restricted-network calls. Verify TURN with real devices without logging addresses, session descriptions or credentials.
4. For isolated Chromium testing use tests/local-auth.py with CALLS_ONLY=yes and a disposable local PostgreSQL database as documented in the harness. tests/live_calls.py optionally uses a transient loopback-only TURN fixture on TCP port 34871 for the fixture user via LOCAL_RTC_TEST_PASSWORD. Never use hosted credentials in this harness.
