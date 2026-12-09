// Viewing devboard over the tailnet, the same host on another port is the tailnet URL of the served app (devboard.json's appPort) or of another board.
export const servedAppUrl = (port: number) => `http://${window.location.hostname}:${port}`
export const boardUrl = (port: number) => servedAppUrl(port) + '/'
