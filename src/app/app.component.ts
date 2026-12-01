import { Component, OnInit } from '@angular/core';
import { Sitios } from './services/sitios';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  constructor(private sitiosService: Sitios) {}

  async ngOnInit() {
    const oscuro = await this.sitiosService.obtenerModoOscuro();
    document.body.classList.toggle('ion-palette-dark', oscuro);
  }
}