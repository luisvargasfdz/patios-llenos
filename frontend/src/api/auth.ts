import api from "./axios"
import type { LoginRequest, TokenResponse, Usuario } from "@/types"

export const authApi = {
  login: (data: LoginRequest) =>
    api.post<TokenResponse>("/auth/login", data).then((r) => r.data),

  refresh: (refresh_token: string) =>
    api.post<{ access_token: string }>("/auth/refresh", { refresh_token }).then((r) => r.data),

  logout: () => api.post("/auth/logout"),

  me: () => api.get<Usuario>("/auth/me").then((r) => r.data),
}
