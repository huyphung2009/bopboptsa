import type { SupporterRecord } from '../lib/supportService';

export function isMarqueeSupporter(supporter: SupporterRecord): boolean {
  const isTest = (value: string) => /^(?:(?:test|testing|demo|asdf|abc|spam)[\s\d!?._-]*)+$/i.test(value.trim()) || /^(.)\1{4,}$/iu.test(value.trim());
  return Boolean(supporter.display_name?.trim() && supporter.message?.trim()) &&
    !isTest(supporter.display_name) && !isTest(supporter.message);
}
