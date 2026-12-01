import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AlertController, LoadingController } from '@ionic/angular';
import { SitioTuristico } from '../../models/sitio.model';
import { Sitios } from '../../services/sitios';
import { Ubicacion } from '../../services/ubicacion';

@Component({
  selector: 'app-inicio',
  templateUrl: './inicio.page.html',
  styleUrls: ['./inicio.page.scss'],
  standalone: false
})
export class InicioPage implements OnInit, OnDestroy {
  private navSub?: Subscription;
  private obteniendoGPS = false;
  totalSitios: number = 0;
  totalFavoritos: number = 0;
  totalVisitados: number = 0;
  ubicacionDisponible: boolean = false;

  resumenCategorias = [
    { nombre: 'Naturaleza', icono: 'leaf-outline', cantidad: 0 },
    { nombre: 'Gastronomía', icono: 'restaurant-outline', cantidad: 0 },
    { nombre: 'Historia', icono: 'library-outline', cantidad: 0 },
    { nombre: 'Cultura', icono: 'color-palette-outline', cantidad: 0 },
    { nombre: 'Recreación', icono: 'happy-outline', cantidad: 0 }
  ];

  sitiosCercanos: SitioTuristico[] = [];
  sitiosDestacados: SitioTuristico[] = [];

  constructor(
    private sitiosService: Sitios,
    private ubicacionService: Ubicacion,
    private router: Router,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController,
    private zone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    // Al terminar CUALQUIER navegación, refrescar Inicio (es barato: solo lee y cuenta).
    // Así no depende del nombre de la ruta ni de los eventos de Ionic.
    this.navSub = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => {
        this.zone.run(async () => {
          await this.refrescarSinGPS();
          this.cdr.detectChanges();
        });
      });

    // Carga inicial al crearse la página
    this.refrescarSinGPS().then(() => this.cdr.detectChanges());
  }

  ngOnDestroy() {
    this.navSub?.unsubscribe();
  }

  // Recarga datos y recalcula cercanos con la última ubicación conocida (sin Loading)
  private async refrescarSinGPS() {
    await this.cargarDatos();
    const pos = (this.ubicacionService as any).ultimaUbicacion;
    if (!pos) return;

    const lista = await this.sitiosService.obtenerTodos();
    lista.forEach((s: any) => {
      s.distanciaKm = this.ubicacionService.calcularDistanciaKm(
        pos.latitud, pos.longitud, s.latitud, s.longitud
      );
    });
    this.ubicacionDisponible = true;
    this.sitiosCercanos = [...lista]
      .sort((a: any, b: any) => (a.distanciaKm ?? Infinity) - (b.distanciaKm ?? Infinity))
      .slice(0, 3);
  }

  async ionViewWillEnter() {
    await this.cargarDatos();
    this.cdr.detectChanges();
    await this.actualizarUbicacion(true);
    this.cdr.detectChanges();
  }

  private async cargarDatos() {
    const lista = await this.sitiosService.obtenerTodos();

    this.totalSitios = lista.length;
    this.totalFavoritos = lista.filter(s => s.favorito === true).length;
    this.totalVisitados = lista.filter(s => s.visitado === true).length;

    this.resumenCategorias.forEach(cat => {
      cat.cantidad = lista.filter(s => s.categoria === cat.nombre).length;
    });

    this.sitiosDestacados = [...lista]
      .sort((a, b) => b.valoracion - a.valoracion)
      .slice(0, 3);
  }

  // silencioso = true  -> actualización automática al entrar (sin Loading ni Alert)
  // silencioso = false -> la pidió el usuario con el botón (con Loading y Alert si falla)
  async actualizarUbicacion(silencioso: boolean = false) {
    if (this.obteniendoGPS) return;

    const lista = await this.sitiosService.obtenerTodos();
    if (lista.length === 0) {
      this.sitiosCercanos = [];
      this.ubicacionDisponible = false;
      this.cdr.detectChanges();
      return;
    }

    this.obteniendoGPS = true;
    let loading: HTMLIonLoadingElement | undefined;
    if (!silencioso) {
      loading = await this.loadingCtrl.create({ message: 'Obteniendo ubicación...' });
      await loading.present();
    }

    try {
      const pos = await this.ubicacionService.obtenerUbicacionActual();
      // Compartir la última ubicación con Explorar (sin depender de cambios en el servicio)
      (this.ubicacionService as any).ultimaUbicacion = pos;

      lista.forEach(s => {
        s.distanciaKm = this.ubicacionService.calcularDistanciaKm(
          pos.latitud, pos.longitud, s.latitud, s.longitud
        );
      });

      this.ubicacionDisponible = true;
      this.sitiosCercanos = [...lista]
        .sort((a, b) => (a.distanciaKm ?? Infinity) - (b.distanciaKm ?? Infinity))
        .slice(0, 3);
    } catch (error) {
      this.ubicacionDisponible = false;
      this.sitiosCercanos = [];
      if (!silencioso) {
        await this.mostrarAlertaGPS();
      }
    } finally {
      this.obteniendoGPS = false;
      if (loading) {
        await loading.dismiss();
      }
      this.cdr.detectChanges();
    }
  }

  private async mostrarAlertaGPS() {
    const alert = await this.alertCtrl.create({
      header: 'No se pudo obtener la ubicación',
      message: 'Revisa que el GPS esté activo y que hayas dado el permiso de ubicación.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Reintentar', handler: () => { this.actualizarUbicacion(); } }
      ]
    });
    await alert.present();
  }

  irACategoria(categoria: string) {
    this.router.navigate(['/tabs/explorar'], { queryParams: { categoria } });
  }

  irAExplorar(orden: string) {
    this.router.navigate(['/tabs/explorar'], { queryParams: { orden } });
  }

  abrirDetalle(id: number) {
    this.router.navigate(['/detalle', id]);
  }
}