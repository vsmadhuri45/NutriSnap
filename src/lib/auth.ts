import { fetchMeals, fetchProfile, fetchWater, type SessionUser } from '@/lib/backend';
import type { Profile } from '@/lib/goals';
import { useStore } from '@/lib/store';

type Dispatch = ReturnType<typeof useStore>['dispatch'];

/**
 * After any successful sign-in: record the user, then pull their saved
 * profile and meals so a second device or browser shows the same history.
 * If the server has no profile yet (a brand-new account), the profile filled
 * in during onboarding is saved to it instead.
 * Returns whether the user now has a profile.
 */
export async function finishSignIn(dispatch: Dispatch, user: SessionUser, localProfile: Profile | null) {
  dispatch({
    type: 'signIn',
    user: { id: user.userId, name: user.name ?? localProfile?.name ?? 'You', provider: user.provider, email: user.email },
  });
  const [remoteProfile, meals, water] = await Promise.all([fetchProfile(), fetchMeals(), fetchWater()]);
  dispatch({ type: 'loadRemote', profile: remoteProfile, meals });
  dispatch({ type: 'loadWater', water });
  if (!remoteProfile && localProfile) dispatch({ type: 'setProfile', profile: localProfile });
  return Boolean(remoteProfile ?? localProfile);
}
