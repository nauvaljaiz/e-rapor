export { auth, googleProvider, testConnection } from '../../firebase';
export {
  mapFirebaseAuthError,
  resolveAuthGateState,
  resolveAuthRedirectPath,
  validateLoginForm,
  type AuthGateInput,
  type AuthGateState,
  type EmailPasswordValidationResult,
} from '../../utils/authHelpers';
