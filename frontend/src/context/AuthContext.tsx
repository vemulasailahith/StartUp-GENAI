import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../lib/api'
import type { LoginRequest, RegisterRequest, UserPublicResponse } from '../types/api'

interface AuthContextValue {
  user: UserPublicResponse | null
  token: string | null
  loading: boolean
  login: (payload: LoginRequest) => Promise<UserPublicResponse>
  demoLogin: () => Promise<UserPublicResponse>
  register: (payload: RegisterRequest) => Promise<UserPublicResponse>
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserPublicResponse | null>(null)
  const [token, setToken] = useState<string | null>(() => getStoredToken())
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()))

  const logout = useCallback(() => {
    setStoredToken(null)
    setToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout()
    })
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const refreshUser = useCallback(async () => {
    const existing = getStoredToken()
    if (!existing) {
      setUser(null)
      setToken(null)
      setLoading(false)
      return
    }
    try {
      const me = await api.me()
      setToken(existing)
      setUser(me)
    } catch {
      logout()
    } finally {
      setLoading(false)
    }
  }, [logout])

  useEffect(() => {
    void refreshUser()
  }, [refreshUser])

  const login = useCallback(async (payload: LoginRequest) => {
    const tokenRes = await api.login(payload)
    setStoredToken(tokenRes.access_token)
    setToken(tokenRes.access_token)
    const me = await api.me()
    setUser(me)
    return me
  }, [])

  const demoLogin = useCallback(async () => {
    const tokenRes = await api.demoLogin()
    setStoredToken(tokenRes.access_token)
    setToken(tokenRes.access_token)
    const me = await api.me()
    setUser(me)
    return me
  }, [])

  const register = useCallback(
    async (payload: RegisterRequest) => {
      await api.register(payload)
      return login({ email: payload.email, password: payload.password })
    },
    [login]
  )

  const value = useMemo(
    () => ({ user, token, loading, login, demoLogin, register, logout, refreshUser }),
    [user, token, loading, login, demoLogin, register, logout, refreshUser]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
