export function tournamentApi(root: string): ((req: any, res: any, next: (error?: Error) => void) => void) & { close: () => void }
