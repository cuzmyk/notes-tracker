// Записка по docs/contract.md
export interface Note {
  id: string
  title: string
  body: string
  tags: string[]
  position: number
  createdAt: string
  updatedAt: string
}
