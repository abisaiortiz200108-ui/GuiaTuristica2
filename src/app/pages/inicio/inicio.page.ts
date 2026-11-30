import { Component } from '@angular/core';
import { Router } from '@angular/router';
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
export class InicioPage {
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
    private alertCtrl: AlertController
  ) {}

  async ionViewWillEnter() {
    await this.cargarDatos();
    await this.actualizarUbicacion();
  }

  private async cargarDatos() {
    console.log('Inicio cargando...', await this.sitiosService.obtenerTodos());
    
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

  async actualizarUbicacion() {
    const lista = await this.sitiosService.obtenerTodos();
    if (lista.length === 0) {
      this.sitiosCercanos = [];
      this.ubicacionDisponible = false;
      return;
    }

    const loading = await this.loadingCtrl.create({ message: 'Obteniendo ubicación...' });
    await loading.present();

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
      await this.mostrarAlertaGPS();
    } finally {
      await loading.dismiss();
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