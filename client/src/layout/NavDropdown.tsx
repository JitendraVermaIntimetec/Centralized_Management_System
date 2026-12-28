import { NavLink } from 'react-router-dom'

export type NavDropdownLink = {
  to: string
  label: string
  end?: boolean
  isActive?: (isActive: boolean) => boolean
}

export function NavDropdown({
  label,
  isSectionActive,
  isOpen,
  onToggle,
  links,
}: {
  label: string
  isSectionActive: boolean
  isOpen: boolean
  onToggle: () => void
  links: NavDropdownLink[]
}) {
  return (
    <div className="nav-group">
      <button
        type="button"
        className={
          isSectionActive ? 'nav-link nav-dropdown active' : 'nav-link nav-dropdown'
        }
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <span>{label}</span>
        <span
          className={isOpen ? 'nav-dropdown-arrow open' : 'nav-dropdown-arrow'}
          aria-hidden="true"
        />
      </button>
      {isOpen ? (
        <div className="nav-submenu">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                (link.isActive ? link.isActive(isActive) : isActive)
                  ? 'nav-link active'
                  : 'nav-link'
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>
      ) : null}
    </div>
  )
}
