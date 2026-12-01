import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, tap } from 'rxjs';
import { API_BASE_URL, ApiResponse, UserProfile } from '../models/app.models';

export interface TokenData {
  token: string;
  refreshToken: string;
  expiryDate: string;
  refreshTokenExpiryDate?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly baseUrl = `${API_BASE_URL}/api/accounts`;

  // Fallback 7-day refresh lifetime if server response omits refreshTokenExpiryDate
  private readonly DEFAULT_REFRESH_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

  private authStateSubject = new BehaviorSubject<boolean>(this.hasValidCredentials());
  public authState$ = this.authStateSubject.asObservable();

  constructor(private http: HttpClient) {}

  login(credentials: { email: string; password: string }): Observable<ApiResponse<TokenData>> {
    return this.http.post<ApiResponse<TokenData>>(`${this.baseUrl}/login`, credentials).pipe(
      tap(res => {
        if (res.isSuccess && res.data) {
          this.saveTokens(res.data.token, res.data.refreshToken, res.data.refreshTokenExpiryDate);
        }
      })
    );
  }

  refreshToken(): Observable<ApiResponse<TokenData>> {
    const refreshToken = localStorage.getItem('sr_owner_refresh') || '';
    return this.http.post<ApiResponse<TokenData>>(`${this.baseUrl}/refresh-token`, { refreshToken }).pipe(
      tap(res => {
        if (res.isSuccess && res.data) {
          this.saveTokens(res.data.token, res.data.refreshToken, res.data.refreshTokenExpiryDate);
        }
      })
    );
  }

  register(data: { email: string; password: string; fullName?: string; storeName?: string }): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/register`, data);
  }

  sendActivation(email: string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/account-activations`, { email });
  }

  verifyActivation(email: string, code: string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/account-activations/verify`, { email, code });
  }

  sendResetCode(email: string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/account-resets`, { email });
  }

  verifyResetCode(data: { email: string; code: string; newPassword: string }): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/account-resets/verify`, data);
  }

  getProfile(): Observable<ApiResponse<UserProfile>> {
    return this.http.get<ApiResponse<UserProfile>>(`${this.baseUrl}/me`, {
      headers: this.getAuthHeaders()
    });
  }

  updateProfile(data: any): Observable<ApiResponse<any>> {
    return this.http.patch<ApiResponse<any>>(`${this.baseUrl}/me`, data, {
      headers: this.getAuthHeaders()
    });
  }

  sendChangePasswordCode(email: string): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/account-passwordchanges`, { email });
  }

  verifyChangePasswordCode(data: { email: string; code: string; oldPassword: string; newPassword: string }): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/account-passwordchanges/verify`, data);
  }

  changePassword(data: { currentPassword: string; newPassword: string }): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/change-password`, data, {
      headers: this.getAuthHeaders()
    });
  }

  deleteMe(): Observable<ApiResponse<any>> {
    return this.http.delete<ApiResponse<any>>(`${this.baseUrl}/me`, {
      headers: this.getAuthHeaders()
    });
  }

  saveTokens(token: string, refreshToken: string, refreshTokenExpiryDate?: string) {
    const parsedExpiry = refreshTokenExpiryDate ? Date.parse(refreshTokenExpiryDate) : NaN;
    const refreshExpiresAt = !Number.isNaN(parsedExpiry)
      ? parsedExpiry
      : Date.now() + this.DEFAULT_REFRESH_LIFETIME_MS;

    localStorage.setItem('sr_owner_token', token);
    localStorage.setItem('sr_owner_refresh', refreshToken);
    localStorage.setItem('sr_owner_expires_at', refreshExpiresAt.toString());
    this.authStateSubject.next(true);
  }

  hasValidCredentials(): boolean {
    const token = localStorage.getItem('sr_owner_token');
    const refreshToken = localStorage.getItem('sr_owner_refresh');
    const expiresAt = localStorage.getItem('sr_owner_expires_at');
    if (!token || !refreshToken || !expiresAt) {
      return false;
    }
    if (Date.now() > Number(expiresAt)) {
      return false;
    }
    return true;
  }

  isAccessTokenValid(): boolean {
    const token = localStorage.getItem('sr_owner_token');
    if (!token) return false;
    return !this.isJwtExpired(token);
  }

  isJwtExpired(token: string): boolean {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return true;
      const payload = JSON.parse(atob(parts[1]));
      if (payload && payload.exp) {
        // Consider expired 10 seconds early to avoid race conditions on edge
        return Date.now() >= payload.exp * 1000 - 10000;
      }
    } catch {
      return true;
    }
    return false;
  }

  getToken(): string | null {
    if (!this.hasValidCredentials()) {
      if (localStorage.getItem('sr_owner_token') || localStorage.getItem('sr_owner_refresh')) {
        this.logout(false);
      }
      return null;
    }
    return localStorage.getItem('sr_owner_token');
  }

  getRefreshToken(): string | null {
    if (!this.hasValidCredentials()) {
      return null;
    }
    return localStorage.getItem('sr_owner_refresh');
  }

  getAuthHeaders(): HttpHeaders {
    const token = this.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token || ''}`
    });
  }

  logout(notifyServer: boolean = true) {
    const refreshToken = localStorage.getItem('sr_owner_refresh');
    const accessToken = localStorage.getItem('sr_owner_token');

    localStorage.removeItem('sr_owner_token');
    localStorage.removeItem('sr_owner_refresh');
    localStorage.removeItem('sr_owner_expires_at');
    this.authStateSubject.next(false);

    if (notifyServer && refreshToken) {
      const headers = accessToken ? new HttpHeaders({ Authorization: `Bearer ${accessToken}` }) : undefined;
      this.http.post(`${this.baseUrl}/logout`, { refreshToken }, { headers }).subscribe({
        error: () => {}
      });
    }
  }
}
