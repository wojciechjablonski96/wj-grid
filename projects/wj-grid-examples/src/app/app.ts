import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Shows one example, alone, for the page of the documentation that frames it. */
@Component({
  selector: 'example-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
})
export class App {}
