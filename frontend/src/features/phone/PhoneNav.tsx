import { Link, useLocation } from 'react-router-dom'
import { inSection, sections } from '../../app/navigation'

export function PhoneNav() {
  const { pathname } = useLocation()
  return (
    <nav className="mobile-nav" aria-label="Main navigation">
      {sections.map((section) => {
        const { to, label, icon: Icon } = section
        return (
          <Link key={to} to={to} aria-current={inSection(section, pathname) ? 'page' : undefined}>
            <span className="tab-icon">
              <Icon size={22} aria-hidden="true" />
            </span>
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
