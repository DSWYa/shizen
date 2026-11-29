const SLOT_LABEL: Record<string, string> = { name: 'your name', country: 'your country', job: 'your job', hobby: 'your hobby' };
/** "{name}です" -> "〈your name〉です" for display. */
export const showSlots = (ja: string) => ja.replace(/\{([a-z]+)\}/g, (_, k: string) => `〈${SLOT_LABEL[k] ?? k}〉`);
