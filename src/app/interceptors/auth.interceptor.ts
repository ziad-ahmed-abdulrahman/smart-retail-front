import { HttpRequest, HttpHandlerFn, HttpEvent, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, catchError, switchMap, filter, take } from 'rxjs';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

const PUBLIC_AUTH_ROUTES = [
  '/api/accounts/login',
  '/api/accounts/register',
  '/api/accounts/refresh-token',
  '/api/accounts/logout',
  '/api/accounts/account-activations',
  '/api/accounts/account-resets',
  '/api/accounts/account-passwordchanges'
];

function addAuthorizationHeader(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({
    headers: req.headers.set('Authorization', `Bearer ${token}`)
  });
}

function isPublicAuthRequest(url: string): boolean {
  return PUBLIC_AUTH_ROUTES.some(route => url.toLowerCase().includes(route));
}

export function authInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
  const authService = inject(AuthService);

  if (isPublicAuthRequest(req.url)) {
    return next(req);
  }

  const token = authService.getToken();
  const authReq = token ? addAuthorizationHeader(req, token) : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401) {
        return throwError(() => error);
      }

      const refreshToken = authService.getRefreshToken();
      if (!refreshToken) {
        authService.logout(false);
        return throwError(() => error);
      }

      if (!isRefreshing) {
        isRefreshing = true;
        refreshTokenSubject.next(null);

        return authService.refreshToken().pipe(
          switchMap(res => {
            isRefreshing = false;
            const newAccessToken = res.data?.token;
            if (!res.isSuccess || !newAccessToken) {
              refreshTokenSubject.next('');
              authService.logout(false);
              return throwError(() => error);
            }
            refreshTokenSubject.next(newAccessToken);
            return next(addAuthorizationHeader(req, newAccessToken));
          }),
          catchError(refreshErr => {
            isRefreshing = false;
            refreshTokenSubject.next('');
            authService.logout(false);
            return throwError(() => refreshErr);
          })
        );
      }

      return refreshTokenSubject.pipe(
        filter(newToken => newToken !== null),
        take(1),
        switchMap(newToken => {
          if (!newToken) {
            return throwError(() => error);
          }
          return next(addAuthorizationHeader(req, newToken));
        })
      );
    })
  );
}
