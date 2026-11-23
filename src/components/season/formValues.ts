export const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)
export const commaList = (text: string) => [...new Set(text.split(',').map((item) => item.trim()).filter(Boolean))]
export const timestamp = () => new Date().toISOString()
