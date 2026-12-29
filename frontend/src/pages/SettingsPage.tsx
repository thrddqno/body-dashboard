import { NavLink, Outlet } from 'react-router-dom'
import { PageHeader } from '../components/shared'

export function SettingsPage() {
  return (
    <>
      <PageHeader
        back="/more"
        context="Preferences"
        title="Settings"
        description="Choose how AI works with your training journal."
      />
      <nav className="settings-tabs" aria-label="Settings sections">
        <NavLink to="/settings/ai">AI connectors</NavLink>
        <NavLink to="/settings/mcp">MCP</NavLink>
      </nav>
      <Outlet />
    </>
  )
}
