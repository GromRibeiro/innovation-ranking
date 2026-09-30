import { useLocation } from 'react-router-dom'

/** Mostra a rota atual (para testar redirecionamentos sem inspecionar o DOM). */
export function LocationDisplay() {
  const location = useLocation()
  return <output aria-label="Rota atual">{`${location.pathname}${location.search}`}</output>
}
