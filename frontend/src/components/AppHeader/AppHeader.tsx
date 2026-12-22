export interface AppHeaderProps {
  title: string
}

export function AppHeader({ title }: AppHeaderProps) {
  return <h1>{title}</h1>
}
