import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, map } from "rxjs";

import { API_URL } from "../../api-url";
import { Plugin, PluginAttribute, PluginAttributesResponse } from "./plugin.model";

@Injectable({providedIn: 'root'})

export class PluginService {
    private readonly http = inject(HttpClient);
    private readonly apiUrl = inject(API_URL);

    getPlugins(): Observable<Plugin[]> {
        return this.http.get<Plugin[]>(`${this.apiUrl}/plugins`)
    }

    getAttributes(pluginId: string): Observable<PluginAttribute[]> {
        return this.http.get<PluginAttributesResponse>(`${this.apiUrl}/plugins/${encodeURIComponent(pluginId)}/attributes`)
        .pipe(map((response) => response.attributes));
    } 
    
}
