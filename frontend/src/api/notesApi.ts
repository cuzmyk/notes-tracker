import notesData from './notes.json'
import type { Note } from './types'

const notes: Note[] = notesData

export async function listNotes(): Promise<Note[]> {
  return notes
    .map((note) => ({ ...note, tags: [...note.tags] }))
    .sort((a, b) => a.position - b.position)
}
