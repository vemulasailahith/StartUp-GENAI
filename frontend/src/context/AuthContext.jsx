import { useCallback, useEffect, useState } from 'react'
import { authApi, getStoredToken, setStoredToken } from '../api/client'
import { AuthContext } from './authContextValue'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(() => Boolean(getStoredToken()))

  const refreshUser = useCallback(async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setIsLoading(false)
      return null
    }

    try {
      const profile = await authApi.me()
      setUser(profile)
      return profile
    } catch {
      setStoredToken(null)
      setUser(null)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!getStoredToken()) {
      return undefined
    }

    let cancelled = false
    authApi
      .me()
      .then((profile) => {
        if (!cancelled) {
          setUser(profile)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStoredToken(null)
          setUser(null)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async ({ email, password }) => {
    const tokenData = await authApi.login({ email, password })
    setStoredToken(tokenData.access_token)
    const profile = await authApi.me()
    setUser(profile)
    return profile
  }, [])

  const register = useCallback(async ({ full_name, email, password }) => {
    await authApi.register({ full_name, email, password })
    const tokenData = await authApi.login({ email, password })
    setStoredToken(tokenData.access_token)
    const profile = await authApi.me()
    setUser(profile)
    return profile
  }, [])

  const logout = useCallback(() => {
    setStoredToken(null)
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        isLoading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
