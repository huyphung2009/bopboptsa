import { createContext, useCallback, useContext } from 'react';
import type { Exam } from '../types/exam';
import { isIrtScoreReleased } from '../utils/examRelease';

export const IrtVisibilityContext = createContext({ hidden: true, isSuperAdmin: false });

export function useIrtVisibility() {
  const { hidden, isSuperAdmin } = useContext(IrtVisibilityContext);
  return useCallback((exam?: Exam | null) => isSuperAdmin || Boolean(exam && isIrtScoreReleased(exam, false, Date.now(), hidden)), [hidden, isSuperAdmin]);
}
