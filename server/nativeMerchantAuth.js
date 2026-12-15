const header = 'X-Rupesh-Native-Role';

export function createNativeMerchantAuth({ firebaseAuth, merchantOnboarding, HttpError }) {
  const presented = (req) => req.get(header) !== undefined;

  async function identity(req) {
    const role = req.get(header);
    if (role !== 'platform-admin' && role !== 'merchant') {
      throw new HttpError(400, 'Select Admin or Merchant before signing in.');
    }
    const bearer = req.get('Authorization') ?? '';
    const token = bearer.length <= 10000 ? /^Bearer ([\w.-]+)$/.exec(bearer)?.[1] : null;
    if (!token) throw new HttpError(401, 'Google sign-in is required.', 'NATIVE_SIGN_IN_REQUIRED');

    let decoded;
    try {
      decoded = await firebaseAuth.verifyIdToken(token, true);
    } catch (error) {
      if (error?.code && !error.code.startsWith('auth/')) throw error;
      throw new HttpError(401, 'Your sign-in expired. Sign in again.', 'NATIVE_SIGN_IN_REQUIRED');
    }
    const user = await firebaseAuth.getUser(decoded.uid);
    return { role, decoded, user };
  }

  async function authorize(req, connect = false) {
    const { role, decoded, user } = await identity(req);
    const access = await merchantOnboarding.authorize(role, decoded, user, connect, { native: true });
    return { user, uid: user.uid, role: access.role, workspace: access.workspace };
  }

  async function requestAccess(req) {
    const { role, decoded, user } = await identity(req);
    if (role !== 'merchant') throw new HttpError(403, 'Merchant sign-in is required to request access.');
    return merchantOnboarding.requestAccess(decoded, user);
  }

  function forMerchantRoute(webAuth) {
    return async (req, res, next) => {
      if (!presented(req)) return webAuth(req, res, next);
      try {
        req.auth = await authorize(req);
      } catch (error) {
        return next(error);
      }
      next();
    };
  }

  return { authorize, requestAccess, forMerchantRoute };
}
