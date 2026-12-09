import { RouterProvider } from 'react-router-dom'
import { AccessGate } from '../components/auth/AccessGate'
import { AccessProvider } from '../features/access/access-context'
import { router } from './router'
import { PublicAppointmentConfirmation } from '../features/agenda/PublicAppointmentConfirmation'
import { SadPublicBooking } from '../features/agenda/SadPublicBooking'
import { CapoAutomaticVersionUpdate } from '../components/system/CapoAutomaticVersionUpdate'

export function AppProviders() {
  // Página de token público: não exige a sessão interna dos profissionais.
  if (window.location.pathname === '/confirmar-consulta') return <PublicAppointmentConfirmation />
  if (window.location.pathname === '/agendamento-estomaterapia' ||
      window.location.pathname === '/agendamento-sad') return <SadPublicBooking />
  return (
    <AccessProvider>
      <AccessGate>
        <CapoAutomaticVersionUpdate />
        <RouterProvider router={router} />
      </AccessGate>
    </AccessProvider>
  )
}
