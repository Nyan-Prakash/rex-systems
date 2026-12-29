/**
 * The openings a take in the archive style can start with. "evidence" is the plain one: the first source
 * behind the speaker, under the script's title. The others are animated templates, filled in for each take.
 * Kept free of imports: the pipeline and the app's server both read it.
 */
export const OPENING_KINDS = ['evidence', 'number', 'blackout', 'versus', 'casefile', 'map', 'countdown', 'stack', 'quiz', 'popup', 'pile', 'slam'] as const;
export type OpeningKind = (typeof OPENING_KINDS)[number];
/** The templates the app chooses between for a new take. The paper pop-up only suits a boss on a stage, so it is no longer chosen. The quiz (guess the answer) was dropped too; both still play in takes already made with them. */
export const OPENING_TEMPLATES = ['slam', 'pile', 'number', 'blackout', 'versus', 'casefile', 'map', 'countdown', 'stack'] as const satisfies readonly OpeningKind[];
/** What a version is called in a test. */
export const OPENING_LABELS: Record<OpeningKind, string> = {evidence: 'evidence first', number: 'number slam', blackout: 'blacked out', versus: 'versus', casefile: 'case file', map: 'pin on a map', countdown: 'countdown', stack: 'stack that topples', quiz: 'guess the answer', popup: 'paper pop-up', pile: 'photo and proof', slam: 'thrown in'};
/** What kind of hook each template is. A test's three openings are of three different kinds. */
export const OPENING_GROUP: Record<(typeof OPENING_TEMPLATES)[number], string> = {slam: 'clash', pile: 'photo', number: 'number', countdown: 'number', blackout: 'quote', versus: 'comparison', casefile: 'person', map: 'place', stack: 'arc'};
