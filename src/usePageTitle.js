import { useEffect } from 'react'

export default function usePageTitle(title) {
  useEffect(() => {
    const prev = document.title
    document.title = title ? `${title} | Rice Shop` : 'Rice Shop'
    return () => { document.title = prev }
  }, [title])
}
